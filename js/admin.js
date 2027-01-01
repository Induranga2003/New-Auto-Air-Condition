import {
  getSupabaseClient,
  isSupabaseConfigured,
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  STORAGE_BUCKET,
} from './supabase-client.js';
import { resolveMediaUrl } from './asset-resolver.js';
import {
  buildHoursSummary,
  evaluateCurrentStatus,
  formatDateReadable,
} from './hours-utils.js';
import {
  optimizeImageForWeb,
  formatBytes,
  slugifyFilename,
} from './image-optimizer.js';
import { initAnalyticsModule } from './analytics-admin.js';

const supabase = getSupabaseClient();

const SECTION_META = {
  overview: ['Dashboard Overview', 'Live status and summary for New Auto Air Condition'],
  media: ['Photo & Gallery Management', 'Upload, optimize, replace, and organize workshop photography'],
  business: ['Business Information', 'Manage contact numbers, WhatsApp, address, and map links'],
  hours: ['Opening Hours & Closures', 'Configure weekly schedule, Sunday/Poya rules, and closure notices'],
  services: ['Services Management', 'Create, price, reorder, show/hide, and edit workshop services'],
  homepage: ['Homepage & Announcements', 'Edit hero banners, section copy, CTAs, and promotional notices'],
  seo: ['SEO & Open Graph', 'Manage search metadata, social share images, and image alt text'],
  analytics: ['Analytics & Performance', 'Website traffic, customer inquiries, SEO search metrics, and workshop performance'],
};

const state = {
  user: null,
  adminProfile: null,
  businessSettings: null,
  businessHours: [],
  services: [],
  galleryImages: [],
  homepageContent: null,
  announcements: [],
  uploadQueue: [],
  mediaFilter: 'all',
  replaceTargetId: null,
  pickerCallback: null,
};

// ============================================================================
// DOM HELPERS & TOASTS
// ============================================================================
const $ = (id) => document.getElementById(id);

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(message, type = 'info') {
  const stack = $('toast-stack');
  if (!stack) return;
  const toast = document.createElement('div');
  toast.className = `toast is-${type}`;
  toast.innerHTML = `<span>${escapeHtml(message)}</span><button type="button" class="toast-close" aria-label="Dismiss">&times;</button>`;
  toast.querySelector('.toast-close').addEventListener('click', () => toast.remove());
  stack.appendChild(toast);
  setTimeout(() => toast.remove(), 4800);
}

function setButtonBusy(btn, busy, busyText = 'Saving…') {
  if (!btn) return;
  if (busy) {
    btn.dataset.origText = btn.textContent;
    btn.textContent = busyText;
    btn.disabled = true;
  } else {
    btn.textContent = btn.dataset.origText || btn.textContent;
    btn.disabled = false;
  }
}

function openModal(id) {
  const el = $(id);
  if (el) el.hidden = false;
}

function closeModal(id) {
  const el = $(id);
  if (el) el.hidden = true;
}

function formatRelativeTime(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Intl.DateTimeFormat('en-LK', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

// ============================================================================
// AUTHENTICATION & ADMIN AUTHORIZATION GATE
// ============================================================================
async function verifyAdminSession() {
  const bootEl = $('auth-boot');
  const authScreen = $('auth-screen');
  const shellEl = $('admin-shell');
  const configWarn = $('config-warning');

  if (!isSupabaseConfigured() || !supabase) {
    bootEl.hidden = true;
    authScreen.hidden = false;
    shellEl.hidden = true;
    configWarn.hidden = false;
    $('login-submit').disabled = true;
    return;
  }

  try {
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error || !session?.user) {
      showLoginScreen();
      return;
    }

    const adminRow = await fetchAuthorizedAdmin(session.user.id);
    if (!adminRow) {
      await supabase.auth.signOut();
      showLoginScreen('Access denied: this account is not registered as an active administrator.');
      return;
    }

    state.user = session.user;
    state.adminProfile = adminRow;
    bootEl.hidden = true;
    authScreen.hidden = true;
    shellEl.hidden = false;

    renderAdminIdentity();
    await loadAllCmsData();
  } catch (err) {
    console.error(err);
    showLoginScreen(err.message || 'Unable to verify session.');
  }
}

async function fetchAuthorizedAdmin(userId) {
  const { data, error } = await supabase
    .from('admin_users')
    .select('id, email, full_name, role, is_active')
    .eq('id', userId)
    .eq('is_active', true)
    .maybeSingle();
  if (error) {
    throw new Error(`Admin verification failed: ${error.message}`);
  }
  return data;
}

function showLoginScreen(errorMessage = '') {
  $('auth-boot').hidden = true;
  $('admin-shell').hidden = true;
  $('auth-screen').hidden = false;
  const errEl = $('login-error');
  if (errorMessage) {
    errEl.textContent = errorMessage;
    errEl.hidden = false;
  } else {
    errEl.hidden = true;
  }
}

function renderAdminIdentity() {
  const name = state.adminProfile?.full_name || 'Administrator';
  const email = state.adminProfile?.email || state.user?.email || '';
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || '')
    .join('') || 'NA';
  $('admin-name').textContent = name;
  $('admin-email').textContent = email;
  $('admin-avatar').textContent = initials;
}

$('toggle-password')?.addEventListener('click', () => {
  const input = $('login-password');
  const btn = $('toggle-password');
  const isPwd = input.type === 'password';
  input.type = isPwd ? 'text' : 'password';
  btn.textContent = isPwd ? 'Hide' : 'Show';
});

$('login-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!supabase) return;
  const errEl = $('login-error');
  errEl.hidden = true;

  const email = $('login-email').value.trim();
  const password = $('login-password').value;
  if (!email || !password) {
    errEl.textContent = 'Please enter your email and password.';
    errEl.hidden = false;
    return;
  }

  const submitBtn = $('login-submit');
  setButtonBusy(submitBtn, true, 'Signing in…');

  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;

    const adminRow = await fetchAuthorizedAdmin(data.user.id);
    if (!adminRow) {
      await supabase.auth.signOut();
      throw new Error('This account is not authorized to access the admin dashboard.');
    }

    await supabase
      .from('admin_users')
      .update({ last_login_at: new Date().toISOString() })
      .eq('id', data.user.id);

    state.user = data.user;
    state.adminProfile = adminRow;
    $('auth-screen').hidden = true;
    $('admin-shell').hidden = false;
    renderAdminIdentity();
    await loadAllCmsData();
    showToast('Signed in to Admin Console.', 'success');
  } catch (err) {
    errEl.textContent = err.message || 'Sign in failed.';
    errEl.hidden = false;
  } finally {
    setButtonBusy(submitBtn, false);
  }
});

$('logout-btn')?.addEventListener('click', async () => {
  if (!supabase) return;
  await supabase.auth.signOut();
  state.user = null;
  state.adminProfile = null;
  showLoginScreen();
  showToast('Signed out.', 'info');
});

// ============================================================================
// NAVIGATION & SECTION SWITCHING
// ============================================================================
function switchSection(sectionKey) {
  if (!SECTION_META[sectionKey]) sectionKey = 'overview';

  document.querySelectorAll('#sidebar-nav .nav-item').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.section === sectionKey);
  });

  document.querySelectorAll('#admin-content .panel').forEach((panel) => {
    const active = panel.dataset.panel === sectionKey;
    panel.hidden = !active;
    panel.classList.toggle('is-active', active);
  });

  const [title, subtitle] = SECTION_META[sectionKey];
  $('topbar-title').textContent = title;
  $('topbar-subtitle').textContent = subtitle;

  if (sectionKey === 'analytics' && analyticsController) {
    analyticsController.onPanelOpened();
  }

  closeMobileSidebar();
}

const analyticsController = initAnalyticsModule({
  getSessionUser: () => state.user,
  getServices: () => state.services,
  showToast,
});

document.querySelectorAll('#sidebar-nav .nav-item').forEach((btn) => {
  btn.addEventListener('click', () => switchSection(btn.dataset.section));
});

document.addEventListener('click', (e) => {
  const gotoBtn = e.target.closest('[data-goto]');
  if (gotoBtn) {
    switchSection(gotoBtn.dataset.goto);
  }
  const closeModalBtn = e.target.closest('[data-close-modal]');
  if (closeModalBtn) {
    closeModal(closeModalBtn.dataset.closeModal);
  }
});

function closeMobileSidebar() {
  $('admin-sidebar')?.classList.remove('is-open');
  const bd = $('sidebar-backdrop');
  if (bd) bd.hidden = true;
}

$('mobile-nav-btn')?.addEventListener('click', () => {
  $('admin-sidebar')?.classList.toggle('is-open');
  const bd = $('sidebar-backdrop');
  if (bd) bd.hidden = !$('admin-sidebar')?.classList.contains('is-open');
});
$('sidebar-backdrop')?.addEventListener('click', closeMobileSidebar);

// ============================================================================
// DATA LOADING
// ============================================================================
async function loadAllCmsData() {
  try {
    const [settingsRes, hoursRes, servicesRes, galleryRes, homepageRes, annRes] = await Promise.all([
      supabase.from('business_settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('business_hours').select('*').order('sort_order', { ascending: true }),
      supabase.from('services').select('*').order('display_order', { ascending: true }),
      supabase.from('gallery_images').select('*').order('display_order', { ascending: true }).order('created_at', { ascending: false }),
      supabase.from('homepage_content').select('*').eq('id', 1).maybeSingle(),
      supabase.from('announcements').select('*').order('priority', { ascending: false }).order('created_at', { ascending: false }),
    ]);

    const firstError = [settingsRes, hoursRes, servicesRes, galleryRes, homepageRes, annRes].find((r) => r.error)?.error;
    if (firstError) throw firstError;

    state.businessSettings = settingsRes.data || {};
    state.businessHours = hoursRes.data || [];
    state.services = servicesRes.data || [];
    state.galleryImages = galleryRes.data || [];
    state.homepageContent = homepageRes.data || {};
    state.announcements = annRes.data || [];

    renderAllPanels();
  } catch (err) {
    console.error(err);
    showToast(`Failed to load CMS data: ${err.message}`, 'error');
  }
}

$('refresh-data-btn')?.addEventListener('click', async () => {
  const btn = $('refresh-data-btn');
  setButtonBusy(btn, true, 'Refreshing…');
  await loadAllCmsData();
  setButtonBusy(btn, false);
  showToast('Data synced with Supabase.', 'success');
});

function renderAllPanels() {
  renderTopStatusPill();
  renderOverview();
  renderMediaLibrary();
  populateBusinessForm();
  renderHoursPanel();
  renderServicesList();
  populateHomepageForm();
  renderAnnouncementsList();
  populateSeoPanel();
}

// ============================================================================
// 1. OVERVIEW PANEL
// ============================================================================
function renderTopStatusPill() {
  const status = evaluateCurrentStatus(state.businessHours, state.businessSettings);
  const pill = $('topbar-status-pill');
  const txt = $('topbar-status-text');
  if (pill && txt) {
    pill.classList.toggle('is-open', status.isOpen);
    pill.classList.toggle('is-closed', !status.isOpen);
    txt.textContent = `${status.label} · ${status.detail}`;
  }
}

function renderOverview() {
  const images = state.galleryImages;
  const publishedImages = images.filter((i) => i.is_published).length;
  const services = state.services;
  const visibleServices = services.filter((s) => s.is_visible).length;
  const activeAnn = state.announcements.filter((a) => a.is_active).length;
  const status = evaluateCurrentStatus(state.businessHours, state.businessSettings);
  const s = state.businessSettings || {};

  $('stat-images').textContent = String(images.length);
  $('stat-images-meta').textContent = `${publishedImages} published across site`;

  $('stat-services').textContent = String(services.length);
  $('stat-services-meta').textContent = `${visibleServices} visible on live website`;

  $('stat-open-status').textContent = status.label;
  $('stat-open-detail').textContent = status.detail;

  $('stat-announcements').textContent = String(activeAnn);
  $('stat-announcements-meta').textContent = s.temp_closed ? 'Temporary closure active' : 'Promos & holiday notices';

  $('ov-name').textContent = s.business_name || 'New Auto Air Condition';
  $('ov-phone').textContent = [s.phone_primary, s.phone_secondary].filter(Boolean).join(' / ') || '—';
  $('ov-whatsapp').textContent = s.whatsapp_number ? `+${s.whatsapp_number}` : '—';
  $('ov-address').textContent = [s.address_line, s.city, s.country].filter(Boolean).join(', ') || '—';
  $('ov-hours').textContent = buildHoursSummary(state.businessHours, s);
  $('ov-email').textContent = s.email || '—';

  // Build recently updated feed across all content tables
  const events = [];
  if (s.updated_at) events.push({ kind: 'Settings', label: 'Business information & SEO settings', at: s.updated_at });
  if (state.homepageContent?.updated_at) events.push({ kind: 'Homepage', label: 'Homepage hero & section copy', at: state.homepageContent.updated_at });
  state.businessHours.forEach((h) => {
    if (h.updated_at) events.push({ kind: 'Hours', label: `${h.day_name} (${h.is_open ? 'Open' : 'Closed'})`, at: h.updated_at });
  });
  state.services.forEach((svc) => {
    events.push({ kind: 'Service', label: svc.title, at: svc.updated_at || svc.created_at });
  });
  state.galleryImages.forEach((img) => {
    events.push({ kind: 'Media', label: `${img.title} (${img.placement})`, at: img.updated_at || img.created_at });
  });
  state.announcements.forEach((ann) => {
    events.push({ kind: 'Notice', label: ann.title, at: ann.updated_at || ann.created_at });
  });

  events.sort((a, b) => new Date(b.at) - new Date(a.at));
  const topEvents = events.slice(0, 8);

  const listEl = $('recent-activity-list');
  if (!topEvents.length) {
    listEl.innerHTML = '<p class="empty-muted">No updates recorded yet.</p>';
    return;
  }

  listEl.innerHTML = topEvents
    .map(
      (ev) => `
      <div class="activity-row">
        <div><span class="activity-badge">${escapeHtml(ev.kind)}</span><strong>${escapeHtml(ev.label)}</strong></div>
        <span class="activity-time">${escapeHtml(formatRelativeTime(ev.at))}</span>
      </div>`
    )
    .join('');
}

// ============================================================================
// 2. SUPABASE STORAGE UPLOAD WITH PROGRESS & PHOTO MANAGEMENT
// ============================================================================
async function uploadFileToSupabaseWithProgress(file, folder = 'uploads', onProgress = () => {}) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Session expired. Please sign in again.');

  const cleanName = slugifyFilename(file.name);
  const ext = file.name.split('.').pop()?.toLowerCase() || 'webp';
  const objectPath = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${cleanName}.${ext}`;
  const encodedPath = objectPath.split('/').map(encodeURIComponent).join('/');
  const uploadUrl = `${SUPABASE_URL}/storage/v1/object/${STORAGE_BUCKET}/${encodedPath}`;

  await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', uploadUrl, true);
    xhr.setRequestHeader('apikey', SUPABASE_ANON_KEY);
    xhr.setRequestHeader('Authorization', `Bearer ${session.access_token}`);
    xhr.setRequestHeader('x-upsert', 'true');
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable) {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        let msg = `Upload failed (${xhr.status})`;
        try {
          const parsed = JSON.parse(xhr.responseText);
          msg = parsed.message || parsed.error || msg;
        } catch {
          // ignore JSON parse failure
        }
        reject(new Error(msg));
      }
    };
    xhr.onerror = () => reject(new Error('Network error while uploading image.'));
    xhr.send(file);
  });

  const { data: pub } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(objectPath);
  return {
    storagePath: objectPath,
    publicUrl: pub.publicUrl,
  };
}

const dropzone = $('media-dropzone');
const fileInput = $('media-file-input');

dropzone?.addEventListener('click', () => fileInput?.click());
dropzone?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    fileInput?.click();
  }
});
dropzone?.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropzone.classList.add('is-dragover');
});
dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
dropzone?.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('is-dragover');
  if (e.dataTransfer?.files?.length) {
    queueFilesForOptimization(Array.from(e.dataTransfer.files));
  }
});

fileInput?.addEventListener('change', (e) => {
  if (e.target.files?.length) {
    queueFilesForOptimization(Array.from(e.target.files));
    e.target.value = '';
  }
});

async function queueFilesForOptimization(files) {
  for (const file of files) {
    try {
      const optimized = await optimizeImageForWeb(file);
      const previewUrl = URL.createObjectURL(optimized.file);
      const rawTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ').trim() || 'Workshop Photo';
      state.uploadQueue.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        optimized,
        previewUrl,
        title: rawTitle,
        altText: `${rawTitle} at New Auto Air Condition Gampaha`,
        description: '',
        placement: 'gallery',
        category: 'vehicles',
      });
    } catch (err) {
      showToast(err.message, 'error');
    }
  }
  renderUploadQueue();
}

function renderUploadQueue() {
  const wrap = $('upload-queue');
  const grid = $('queue-grid');
  if (!state.uploadQueue.length) {
    wrap.hidden = true;
    grid.innerHTML = '';
    return;
  }

  wrap.hidden = false;
  const totalOrig = state.uploadQueue.reduce((acc, q) => acc + q.optimized.originalSize, 0);
  const totalOpt = state.uploadQueue.reduce((acc, q) => acc + q.optimized.optimizedSize, 0);
  const savedPct = totalOrig > 0 ? Math.max(0, Math.round((1 - totalOpt / totalOrig) * 100)) : 0;

  $('queue-count-label').textContent = `${state.uploadQueue.length} image${state.uploadQueue.length > 1 ? 's' : ''} ready to publish`;
  $('queue-savings-label').textContent = ` · Optimized ${formatBytes(totalOrig)} → ${formatBytes(totalOpt)} (${savedPct}% smaller)`;

  grid.innerHTML = state.uploadQueue
    .map(
      (item, idx) => `
      <div class="queue-item" data-queue-id="${escapeHtml(item.id)}">
        <img src="${item.previewUrl}" alt="Upload preview">
        <div class="queue-item-meta">
          <span>${item.optimized.width}×${item.optimized.height}px</span>
          <span>${formatBytes(item.optimized.optimizedSize)} (-${item.optimized.savedPercent}%)</span>
        </div>
        <input type="text" data-q-field="title" data-q-idx="${idx}" value="${escapeHtml(item.title)}" placeholder="Image title">
        <input type="text" data-q-field="altText" data-q-idx="${idx}" value="${escapeHtml(item.altText)}" placeholder="SEO Alt text">
        <input type="text" data-q-field="description" data-q-idx="${idx}" value="${escapeHtml(item.description)}" placeholder="Short description (optional)">
        <div class="input-pair">
          <select data-q-field="placement" data-q-idx="${idx}">
            <option value="gallery" ${item.placement === 'gallery' ? 'selected' : ''}>Gallery</option>
            <option value="banner" ${item.placement === 'banner' ? 'selected' : ''}>Homepage Banner</option>
            <option value="service" ${item.placement === 'service' ? 'selected' : ''}>Service Image</option>
            <option value="feature" ${item.placement === 'feature' ? 'selected' : ''}>Feature Image</option>
            <option value="og" ${item.placement === 'og' ? 'selected' : ''}>Open Graph</option>
          </select>
          <select data-q-field="category" data-q-idx="${idx}">
            <option value="vehicles" ${item.category === 'vehicles' ? 'selected' : ''}>Vehicles</option>
            <option value="refill" ${item.category === 'refill' ? 'selected' : ''}>Gas Refill</option>
            <option value="repairs" ${item.category === 'repairs' ? 'selected' : ''}>Repairs</option>
            <option value="banner" ${item.category === 'banner' ? 'selected' : ''}>Banner</option>
            <option value="service" ${item.category === 'service' ? 'selected' : ''}>Service</option>
          </select>
        </div>
        <button type="button" class="btn btn-danger btn-sm" data-remove-queue="${idx}">Remove</button>
      </div>`
    )
    .join('');
}

$('queue-grid')?.addEventListener('input', (e) => {
  const idx = e.target.dataset.qIdx;
  const field = e.target.dataset.qField;
  if (idx !== undefined && field && state.uploadQueue[idx]) {
    state.uploadQueue[idx][field] = e.target.value;
  }
});

$('queue-grid')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-remove-queue]');
  if (!btn) return;
  const idx = Number(btn.dataset.removeQueue);
  const removed = state.uploadQueue.splice(idx, 1)[0];
  if (removed?.previewUrl) URL.revokeObjectURL(removed.previewUrl);
  renderUploadQueue();
});

$('clear-queue-btn')?.addEventListener('click', () => {
  state.uploadQueue.forEach((item) => URL.revokeObjectURL(item.previewUrl));
  state.uploadQueue = [];
  renderUploadQueue();
});

$('publish-queue-btn')?.addEventListener('click', async () => {
  if (!state.uploadQueue.length) return;
  const btn = $('publish-queue-btn');
  const progWrap = $('batch-progress-wrap');
  const progFill = $('batch-progress-fill');
  const progText = $('batch-progress-text');

  setButtonBusy(btn, true, 'Uploading…');
  progWrap.hidden = false;
  progFill.style.width = '0%';
  progText.textContent = '0%';

  try {
    const total = state.uploadQueue.length;
    const maxOrder = state.galleryImages.reduce((m, g) => Math.max(m, g.display_order || 0), 0);

    for (let i = 0; i < total; i++) {
      const item = state.uploadQueue[i];
      const uploaded = await uploadFileToSupabaseWithProgress(
        item.optimized.file,
        item.placement || 'gallery',
        (pct) => {
          const overall = Math.round(((i + pct / 100) / total) * 100);
          progFill.style.width = `${overall}%`;
          progText.textContent = `${overall}%`;
        }
      );

      const { error: dbErr } = await supabase.from('gallery_images').insert({
        title: item.title.trim() || 'Workshop Photo',
        description: item.description.trim(),
        alt_text: item.altText.trim() || item.title.trim(),
        category: item.category,
        placement: item.placement,
        storage_path: uploaded.storagePath,
        image_url: uploaded.publicUrl,
        width: item.optimized.width,
        height: item.optimized.height,
        file_size_bytes: item.optimized.optimizedSize,
        mime_type: item.optimized.mimeType,
        display_order: maxOrder + i + 1,
        is_published: true,
        uploaded_by: state.user?.id || null,
      });

      if (dbErr) throw dbErr;
      URL.revokeObjectURL(item.previewUrl);
    }

    state.uploadQueue = [];
    renderUploadQueue();
    await loadAllCmsData();
    showToast(`Published ${total} optimized image${total > 1 ? 's' : ''}.`, 'success');
  } catch (err) {
    console.error(err);
    showToast(`Upload failed: ${err.message}`, 'error');
  } finally {
    setButtonBusy(btn, false);
    progWrap.hidden = true;
  }
});

// Media Library Filter Tabs
$('media-filter-tabs')?.addEventListener('click', (e) => {
  const tab = e.target.closest('[data-media-filter]');
  if (!tab) return;
  state.mediaFilter = tab.dataset.mediaFilter;
  document.querySelectorAll('#media-filter-tabs .filter-tab').forEach((t) => {
    t.classList.toggle('is-active', t === tab);
  });
  renderMediaLibrary();
});

function renderMediaLibrary() {
  const grid = $('media-library-grid');
  if (!grid) return;
  const list = state.mediaFilter === 'all'
    ? state.galleryImages
    : state.galleryImages.filter((img) => img.placement === state.mediaFilter);

  if (!list.length) {
    grid.innerHTML = '<p class="empty-muted">No images found in this category.</p>';
    return;
  }

  grid.innerHTML = list
    .map((img) => {
      const src = resolveMediaUrl(img.image_url);
      return `
      <article class="media-card" data-media-id="${escapeHtml(img.id)}">
        <div class="media-thumb-wrap">
          <img src="${escapeHtml(src)}" alt="${escapeHtml(img.alt_text || img.title)}" loading="lazy">
          <div class="media-badges">
            <span class="media-badge">${escapeHtml(img.placement)}</span>
            <span class="media-badge">${escapeHtml(img.category)}</span>
            ${img.is_published ? '' : '<span class="media-badge is-draft">Hidden</span>'}
          </div>
        </div>
        <div class="media-card-body">
          <strong>${escapeHtml(img.title)}</strong>
          <p>${escapeHtml(img.description || img.alt_text || 'No description')}</p>
        </div>
        <div class="media-card-actions">
          <button type="button" class="btn btn-secondary" data-edit-media="${escapeHtml(img.id)}">Edit</button>
          <button type="button" class="btn btn-secondary" data-replace-media="${escapeHtml(img.id)}">Replace</button>
          <button type="button" class="btn btn-secondary" data-set-banner="${escapeHtml(img.id)}" title="Use as homepage hero banner">Set Banner</button>
          <button type="button" class="btn btn-danger" data-delete-media="${escapeHtml(img.id)}">Delete</button>
        </div>
      </article>`;
    })
    .join('');
}

$('media-library-grid')?.addEventListener('click', async (e) => {
  const editBtn = e.target.closest('[data-edit-media]');
  if (editBtn) {
    const img = state.galleryImages.find((m) => m.id === editBtn.dataset.editMedia);
    if (!img) return;
    $('med-id').value = img.id;
    $('med-preview').src = resolveMediaUrl(img.image_url);
    $('med-title').value = img.title || '';
    $('med-desc').value = img.description || '';
    $('med-alt').value = img.alt_text || '';
    $('med-placement').value = img.placement || 'gallery';
    $('med-category').value = img.category || 'vehicles';
    $('med-order').value = String(img.display_order ?? 0);
    $('med-published').checked = Boolean(img.is_published);
    openModal('media-modal');
    return;
  }

  const replaceBtn = e.target.closest('[data-replace-media]');
  if (replaceBtn) {
    state.replaceTargetId = replaceBtn.dataset.replaceMedia;
    $('replace-image-input').click();
    return;
  }

  const setBannerBtn = e.target.closest('[data-set-banner]');
  if (setBannerBtn) {
    const img = state.galleryImages.find((m) => m.id === setBannerBtn.dataset.setBanner);
    if (!img) return;
    try {
      const { error } = await supabase
        .from('homepage_content')
        .update({
          hero_banner_url: img.image_url,
          hero_banner_alt: img.alt_text || img.title,
          updated_by: state.user?.id || null,
        })
        .eq('id', 1);
      if (error) throw error;
      await loadAllCmsData();
      showToast(`"${img.title}" set as homepage hero banner.`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
    return;
  }

  const delBtn = e.target.closest('[data-delete-media]');
  if (delBtn) {
    const img = state.galleryImages.find((m) => m.id === delBtn.dataset.deleteMedia);
    if (!img) return;
    if (!window.confirm(`Delete "${img.title}" permanently?`)) return;
    try {
      if (img.storage_path) {
        await supabase.storage.from(STORAGE_BUCKET).remove([img.storage_path]);
      }
      const { error } = await supabase.from('gallery_images').delete().eq('id', img.id);
      if (error) throw error;
      await loadAllCmsData();
      showToast('Image deleted.', 'success');
    } catch (err) {
      showToast(`Delete failed: ${err.message}`, 'error');
    }
  }
});

$('replace-image-input')?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file || !state.replaceTargetId) return;

  const target = state.galleryImages.find((m) => m.id === state.replaceTargetId);
  if (!target) return;

  try {
    showToast('Optimizing and uploading replacement image…', 'info');
    const optimized = await optimizeImageForWeb(file);
    const uploaded = await uploadFileToSupabaseWithProgress(optimized.file, target.placement || 'gallery');

    const { error } = await supabase
      .from('gallery_images')
      .update({
        image_url: uploaded.publicUrl,
        storage_path: uploaded.storagePath,
        width: optimized.width,
        height: optimized.height,
        file_size_bytes: optimized.optimizedSize,
        mime_type: optimized.mimeType,
      })
      .eq('id', target.id);
    if (error) throw error;

    if (target.storage_path && target.storage_path !== uploaded.storagePath) {
      await supabase.storage.from(STORAGE_BUCKET).remove([target.storage_path]);
    }
    await loadAllCmsData();
    showToast('Image replaced successfully.', 'success');
  } catch (err) {
    showToast(`Replace failed: ${err.message}`, 'error');
  } finally {
    state.replaceTargetId = null;
  }
});

$('media-edit-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('save-media-btn');
  setButtonBusy(btn, true);
  try {
    const { error } = await supabase
      .from('gallery_images')
      .update({
        title: $('med-title').value.trim(),
        description: $('med-desc').value.trim(),
        alt_text: $('med-alt').value.trim(),
        placement: $('med-placement').value,
        category: $('med-category').value,
        display_order: Number($('med-order').value || 0),
        is_published: $('med-published').checked,
      })
      .eq('id', $('med-id').value);
    if (error) throw error;
    closeModal('media-modal');
    await loadAllCmsData();
    showToast('Media details updated.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    setButtonBusy(btn, false);
  }
});

// ============================================================================
// 3. BUSINESS INFORMATION MANAGEMENT
// ============================================================================
function populateBusinessForm() {
  const s = state.businessSettings || {};
  $('biz-name').value = s.business_name || '';
  $('biz-years').value = s.years_experience || '';
  $('biz-tagline').value = s.tagline || '';
  $('biz-description').value = s.description || '';
  $('biz-phone1').value = s.phone_primary || '';
  $('biz-phone2').value = s.phone_secondary || '';
  $('biz-whatsapp').value = s.whatsapp_number || '';
  $('biz-email').value = s.email || '';
  $('biz-address').value = s.address_line || '';
  $('biz-city').value = s.city || '';
  $('biz-country').value = s.country || '';
  $('biz-areas').value = s.service_areas || '';
  $('biz-maps-url').value = s.google_maps_url || '';
  $('biz-maps-embed').value = s.google_maps_embed_url || '';
  $('biz-facebook').value = s.facebook_url || '';
  $('biz-reviews').value = s.google_reviews_url || '';
  $('biz-website').value = s.website_url || '';
}

$('business-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('save-business-btn');
  setButtonBusy(btn, true);

  try {
    const waDigits = $('biz-whatsapp').value.replace(/\D/g, '');
    if (waDigits.length < 9) {
      throw new Error('Please enter a valid international WhatsApp number (e.g. 94776635799).');
    }

    const payload = {
      id: 1,
      business_name: $('biz-name').value.trim(),
      years_experience: $('biz-years').value.trim(),
      tagline: $('biz-tagline').value.trim(),
      description: $('biz-description').value.trim(),
      phone_primary: $('biz-phone1').value.trim(),
      phone_secondary: $('biz-phone2').value.trim(),
      whatsapp_number: waDigits,
      email: $('biz-email').value.trim(),
      address_line: $('biz-address').value.trim(),
      city: $('biz-city').value.trim(),
      country: $('biz-country').value.trim(),
      service_areas: $('biz-areas').value.trim(),
      google_maps_url: $('biz-maps-url').value.trim(),
      google_maps_embed_url: $('biz-maps-embed').value.trim(),
      facebook_url: $('biz-facebook').value.trim(),
      google_reviews_url: $('biz-reviews').value.trim(),
      website_url: $('biz-website').value.trim(),
      updated_by: state.user?.id || null,
    };

    const { error } = await supabase.from('business_settings').upsert(payload, { onConflict: 'id' });
    if (error) throw error;
    await loadAllCmsData();
    showToast('Business information saved and published.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    setButtonBusy(btn, false);
  }
});

// ============================================================================
// 4. OPENING HOURS & CLOSURES MANAGEMENT
// ============================================================================
function renderHoursPanel() {
  const tbody = $('hours-tbody');
  if (!tbody) return;

  const sorted = [...state.businessHours].sort((a, b) => (a.sort_order ?? a.day_of_week) - (b.sort_order ?? b.day_of_week));
  tbody.innerHTML = sorted
    .map(
      (h) => `
      <tr data-day-id="${h.id}" data-dow="${h.day_of_week}">
        <td><strong>${escapeHtml(h.day_name)}</strong></td>
        <td>
          <label class="switch">
            <input type="checkbox" class="hr-open" ${h.is_open ? 'checked' : ''}>
            <span class="slider"></span>
          </label>
        </td>
        <td><input type="time" class="hr-start" value="${escapeHtml(String(h.open_time || '08:30').slice(0, 5))}" ${h.is_open ? '' : 'disabled'}></td>
        <td><input type="time" class="hr-end" value="${escapeHtml(String(h.close_time || '17:00').slice(0, 5))}" ${h.is_open ? '' : 'disabled'}></td>
        <td><input type="text" class="hr-note" value="${escapeHtml(h.note || '')}" placeholder="Optional note"></td>
      </tr>`
    )
    .join('');

  const s = state.businessSettings || {};
  $('cfg-closed-sundays').checked = s.closed_on_sundays !== false;
  $('cfg-closed-poya').checked = s.closed_on_poya_days !== false;
  $('cfg-next-poya').value = s.next_poya_date || '';
  $('cfg-poya-notice').value = s.poya_notice || 'Closed on Poya Days';
  $('cfg-temp-closed').checked = Boolean(s.temp_closed);
  $('cfg-temp-title').value = s.temp_closure_title || '';
  $('cfg-temp-message').value = s.temp_closure_message || '';
  $('cfg-temp-until').value = s.temp_closure_until || '';
  $('cfg-hours-override').value = s.hours_summary_override || '';

  updateHoursLivePreview();
}

$('hours-tbody')?.addEventListener('change', (e) => {
  if (e.target.classList.contains('hr-open')) {
    const row = e.target.closest('tr');
    const isOpen = e.target.checked;
    row.querySelector('.hr-start').disabled = !isOpen;
    row.querySelector('.hr-end').disabled = !isOpen;
  }
});

$('apply-standard-hours-btn')?.addEventListener('click', () => {
  document.querySelectorAll('#hours-tbody tr').forEach((row) => {
    const dow = Number(row.dataset.dow);
    const open = dow !== 0;
    row.querySelector('.hr-open').checked = open;
    row.querySelector('.hr-start').value = '08:30';
    row.querySelector('.hr-end').value = '17:00';
    row.querySelector('.hr-start').disabled = !open;
    row.querySelector('.hr-end').disabled = !open;
    if (dow === 0) row.querySelector('.hr-note').value = 'Closed on Sundays';
  });
  showToast('Preset applied. Click "Save Schedule" to publish.', 'info');
});

$('save-hours-btn')?.addEventListener('click', async () => {
  const btn = $('save-hours-btn');
  setButtonBusy(btn, true);
  try {
    const rows = Array.from(document.querySelectorAll('#hours-tbody tr')).map((row) => {
      const id = Number(row.dataset.dayId);
      const existing = state.businessHours.find((h) => h.id === id);
      return {
        id,
        day_of_week: existing.day_of_week,
        day_name: existing.day_name,
        short_name: existing.short_name,
        sort_order: existing.sort_order,
        is_open: row.querySelector('.hr-open').checked,
        open_time: `${row.querySelector('.hr-start').value || '08:30'}:00`,
        close_time: `${row.querySelector('.hr-end').value || '17:00'}:00`,
        note: row.querySelector('.hr-note').value.trim(),
        updated_by: state.user?.id || null,
      };
    });

    const { error } = await supabase.from('business_hours').upsert(rows, { onConflict: 'id' });
    if (error) throw error;
    await loadAllCmsData();
    showToast('Weekly opening hours saved.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    setButtonBusy(btn, false);
  }
});

$('closures-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('save-closures-btn');
  setButtonBusy(btn, true);
  try {
    const payload = {
      id: 1,
      closed_on_sundays: $('cfg-closed-sundays').checked,
      closed_on_poya_days: $('cfg-closed-poya').checked,
      next_poya_date: $('cfg-next-poya').value || null,
      poya_notice: $('cfg-poya-notice').value.trim() || 'Closed on Poya Days',
      temp_closed: $('cfg-temp-closed').checked,
      temp_closure_title: $('cfg-temp-title').value.trim(),
      temp_closure_message: $('cfg-temp-message').value.trim(),
      temp_closure_until: $('cfg-temp-until').value || null,
      hours_summary_override: $('cfg-hours-override').value.trim(),
      updated_by: state.user?.id || null,
    };

    const { error } = await supabase.from('business_settings').upsert(payload, { onConflict: 'id' });
    if (error) throw error;
    await loadAllCmsData();
    showToast('Closure rules and notices updated.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    setButtonBusy(btn, false);
  }
});

function updateHoursLivePreview() {
  const status = evaluateCurrentStatus(state.businessHours, state.businessSettings);
  const summary = buildHoursSummary(state.businessHours, state.businessSettings);
  $('hours-live-status-preview').textContent = `${status.label} — ${status.detail}`;
  $('hours-live-summary-preview').textContent = summary;
}

// ============================================================================
// 5. SERVICES MANAGEMENT
// ============================================================================
function renderServicesList() {
  const list = $('services-admin-list');
  if (!list) return;
  if (!state.services.length) {
    list.innerHTML = '<p class="empty-muted">No services configured yet. Click "+ Add Service" to create one.</p>';
    return;
  }

  list.innerHTML = state.services
    .map((svc) => {
      const thumb = resolveMediaUrl(svc.image_url || '/assets/images/suv-sedan-bay.jpg');
      const priceText = svc.price_label || (svc.price_amount ? `LKR ${Number(svc.price_amount).toLocaleString()}` : 'Inspection & Estimate');
      return `
      <div class="service-admin-row" data-service-id="${escapeHtml(svc.id)}">
        <img class="service-admin-thumb" src="${escapeHtml(thumb)}" alt="${escapeHtml(svc.image_alt || svc.title)}">
        <div class="service-admin-info">
          <div class="service-admin-top">
            <strong>#${svc.display_order} · ${escapeHtml(svc.title)}</strong>
            <span class="pill-tag">${escapeHtml(priceText)}</span>
            ${svc.is_visible ? '' : '<span class="pill-tag is-hidden">Hidden</span>'}
          </div>
          <p>${escapeHtml(svc.short_description)}</p>
        </div>
        <div class="service-admin-actions">
          <label class="switch" title="Show or hide service">
            <input type="checkbox" data-toggle-service="${escapeHtml(svc.id)}" ${svc.is_visible ? 'checked' : ''}>
            <span class="slider"></span>
          </label>
          <button type="button" class="btn btn-secondary btn-sm" data-edit-service="${escapeHtml(svc.id)}">Edit</button>
          <button type="button" class="btn btn-danger btn-sm" data-delete-service="${escapeHtml(svc.id)}">Delete</button>
        </div>
      </div>`;
    })
    .join('');
}

$('add-service-btn')?.addEventListener('click', () => {
  $('service-modal-title').textContent = 'Add New Service';
  $('service-form').reset();
  $('svc-id').value = '';
  $('svc-order').value = String(state.services.length + 1);
  $('svc-visible').checked = true;
  $('svc-image-preview').hidden = true;
  openModal('service-modal');
});

$('svc-title')?.addEventListener('input', () => {
  if (!$('svc-id').value) {
    $('svc-slug').value = slugifyFilename($('svc-title').value);
  }
});

$('svc-image-upload')?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    showToast('Optimizing and uploading service image…', 'info');
    const optimized = await optimizeImageForWeb(file);
    const uploaded = await uploadFileToSupabaseWithProgress(optimized.file, 'service');
    $('svc-image-url').value = uploaded.publicUrl;
    $('svc-image-preview').src = uploaded.publicUrl;
    $('svc-image-preview').hidden = false;
    if (!$('svc-image-alt').value.trim()) {
      $('svc-image-alt').value = `${$('svc-title').value.trim() || 'Auto A/C service'} at New Auto Air Condition Gampaha`;
    }
    showToast('Service image uploaded.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
});

$('services-admin-list')?.addEventListener('change', async (e) => {
  const toggle = e.target.closest('[data-toggle-service]');
  if (!toggle) return;
  const id = toggle.dataset.toggleService;
  try {
    const { error } = await supabase
      .from('services')
      .update({ is_visible: toggle.checked, updated_by: state.user?.id || null })
      .eq('id', id);
    if (error) throw error;
    await loadAllCmsData();
    showToast(`Service ${toggle.checked ? 'visible' : 'hidden'} on website.`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
    toggle.checked = !toggle.checked;
  }
});

$('services-admin-list')?.addEventListener('click', async (e) => {
  const editBtn = e.target.closest('[data-edit-service]');
  if (editBtn) {
    const svc = state.services.find((s) => s.id === editBtn.dataset.editService);
    if (!svc) return;
    $('service-modal-title').textContent = `Edit: ${svc.title}`;
    $('svc-id').value = svc.id;
    $('svc-title').value = svc.title || '';
    $('svc-slug').value = svc.slug || '';
    $('svc-short-desc').value = svc.short_description || '';
    $('svc-full-desc').value = svc.full_description || '';
    $('svc-price-amount').value = svc.price_amount ?? '';
    $('svc-price-label').value = svc.price_label || '';
    $('svc-order').value = String(svc.display_order ?? 0);
    $('svc-page-url').value = svc.page_url || '';
    $('svc-image-url').value = svc.image_url || '';
    $('svc-image-alt').value = svc.image_alt || '';
    $('svc-seo-title').value = svc.seo_title || '';
    $('svc-seo-desc').value = svc.seo_description || '';
    $('svc-visible').checked = Boolean(svc.is_visible);
    if (svc.image_url) {
      $('svc-image-preview').src = resolveMediaUrl(svc.image_url);
      $('svc-image-preview').hidden = false;
    } else {
      $('svc-image-preview').hidden = true;
    }
    openModal('service-modal');
    return;
  }

  const delBtn = e.target.closest('[data-delete-service]');
  if (delBtn) {
    const svc = state.services.find((s) => s.id === delBtn.dataset.deleteService);
    if (!svc) return;
    if (!window.confirm(`Delete service "${svc.title}"?`)) return;
    try {
      const { error } = await supabase.from('services').delete().eq('id', svc.id);
      if (error) throw error;
      await loadAllCmsData();
      showToast('Service deleted.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }
});

$('service-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('save-service-btn');
  setButtonBusy(btn, true);

  try {
    const id = $('svc-id').value;
    const priceRaw = $('svc-price-amount').value.trim();
    const payload = {
      title: $('svc-title').value.trim(),
      slug: slugifyFilename($('svc-slug').value.trim() || $('svc-title').value),
      short_description: $('svc-short-desc').value.trim(),
      full_description: $('svc-full-desc').value.trim(),
      price_amount: priceRaw ? Number(priceRaw) : null,
      price_label: $('svc-price-label').value.trim(),
      display_order: Number($('svc-order').value || 0),
      page_url: $('svc-page-url').value.trim(),
      image_url: $('svc-image-url').value.trim(),
      image_alt: $('svc-image-alt').value.trim(),
      seo_title: $('svc-seo-title').value.trim(),
      seo_description: $('svc-seo-desc').value.trim(),
      is_visible: $('svc-visible').checked,
      whatsapp_service_name: $('svc-title').value.trim(),
      updated_by: state.user?.id || null,
    };

    const query = id
      ? supabase.from('services').update(payload).eq('id', id)
      : supabase.from('services').insert(payload);

    const { error } = await query;
    if (error) throw error;

    closeModal('service-modal');
    await loadAllCmsData();
    showToast(`Service ${id ? 'updated' : 'created'}.`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    setButtonBusy(btn, false);
  }
});

// ============================================================================
// 6. HOMEPAGE CONTENT & ANNOUNCEMENTS
// ============================================================================
function populateHomepageForm() {
  const h = state.homepageContent || {};
  $('hp-hero-eyebrow').value = h.hero_eyebrow || '';
  $('hp-hero-heading').value = h.hero_heading || '';
  $('hp-hero-accent').value = h.hero_heading_accent || '';
  $('hp-hero-desc').value = h.hero_description || '';
  $('hp-cta1-label').value = h.hero_primary_cta_label || '';
  $('hp-cta1-href').value = h.hero_primary_cta_href || '';
  $('hp-cta2-label').value = h.hero_secondary_cta_label || '';
  $('hp-cta2-href').value = h.hero_secondary_cta_href || '';
  $('hp-hero-banner-url').value = h.hero_banner_url || '';
  $('hp-hero-banner-alt').value = h.hero_banner_alt || '';
  $('hp-hero-preview').src = resolveMediaUrl(h.hero_banner_url || '/assets/images/hero-bay.jpg');

  $('hp-about-heading').value = h.about_heading || '';
  $('hp-about-desc').value = h.about_description || '';
  $('hp-services-heading').value = h.services_heading || '';
  $('hp-services-desc').value = h.services_description || '';
  $('hp-feature-heading').value = h.feature_heading || '';
  $('hp-feature-desc').value = h.feature_description || '';
  $('hp-feature-image-url').value = h.feature_image_url || '';
  $('hp-feature-caption').value = h.feature_image_caption || '';
  $('hp-gallery-heading').value = h.gallery_heading || '';
  $('hp-area-heading').value = h.area_heading || '';
  $('hp-area-desc').value = h.area_description || '';
}

$('hp-hero-upload')?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    showToast('Optimizing and uploading homepage banner…', 'info');
    const optimized = await optimizeImageForWeb(file, { maxWidth: 1920, maxHeight: 1400 });
    const uploaded = await uploadFileToSupabaseWithProgress(optimized.file, 'banner');
    $('hp-hero-banner-url').value = uploaded.publicUrl;
    $('hp-hero-preview').src = uploaded.publicUrl;
    showToast('Hero banner uploaded. Click "Save Homepage" to publish.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
});

$('hp-pick-banner-btn')?.addEventListener('click', () => {
  openMediaPicker((img) => {
    $('hp-hero-banner-url').value = img.image_url;
    $('hp-hero-banner-alt').value = img.alt_text || img.title;
    $('hp-hero-preview').src = resolveMediaUrl(img.image_url);
  });
});

$('homepage-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('save-homepage-btn');
  setButtonBusy(btn, true);

  try {
    const payload = {
      id: 1,
      hero_eyebrow: $('hp-hero-eyebrow').value.trim(),
      hero_heading: $('hp-hero-heading').value.trim(),
      hero_heading_accent: $('hp-hero-accent').value.trim(),
      hero_description: $('hp-hero-desc').value.trim(),
      hero_primary_cta_label: $('hp-cta1-label').value.trim(),
      hero_primary_cta_href: $('hp-cta1-href').value.trim(),
      hero_secondary_cta_label: $('hp-cta2-label').value.trim(),
      hero_secondary_cta_href: $('hp-cta2-href').value.trim(),
      hero_banner_url: $('hp-hero-banner-url').value.trim(),
      hero_banner_alt: $('hp-hero-banner-alt').value.trim(),
      about_heading: $('hp-about-heading').value.trim(),
      about_description: $('hp-about-desc').value.trim(),
      services_heading: $('hp-services-heading').value.trim(),
      services_description: $('hp-services-desc').value.trim(),
      feature_heading: $('hp-feature-heading').value.trim(),
      feature_description: $('hp-feature-desc').value.trim(),
      feature_image_url: $('hp-feature-image-url').value.trim(),
      feature_image_caption: $('hp-feature-caption').value.trim(),
      gallery_heading: $('hp-gallery-heading').value.trim(),
      area_heading: $('hp-area-heading').value.trim(),
      area_description: $('hp-area-desc').value.trim(),
      updated_by: state.user?.id || null,
    };

    const { error } = await supabase.from('homepage_content').upsert(payload, { onConflict: 'id' });
    if (error) throw error;
    await loadAllCmsData();
    showToast('Homepage content updated.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    setButtonBusy(btn, false);
  }
});

// Announcements
function renderAnnouncementsList() {
  const container = $('announcements-list');
  if (!container) return;
  if (!state.announcements.length) {
    container.innerHTML = '<p class="empty-muted">No announcements created yet.</p>';
    return;
  }

  container.innerHTML = state.announcements
    .map(
      (a) => `
      <div class="announcement-item">
        <div class="announcement-top">
          <strong>${escapeHtml(a.title)}</strong>
          <span class="pill-tag ${a.is_active ? '' : 'is-hidden'}">${escapeHtml(a.badge_label || a.type)} · ${a.is_active ? 'Active' : 'Inactive'}</span>
        </div>
        <p>${escapeHtml(a.message)}</p>
        <div class="announcement-actions">
          <label class="switch" title="Toggle active">
            <input type="checkbox" data-toggle-ann="${escapeHtml(a.id)}" ${a.is_active ? 'checked' : ''}>
            <span class="slider"></span>
          </label>
          <div class="header-btn-group">
            <button type="button" class="btn btn-secondary btn-sm" data-edit-ann="${escapeHtml(a.id)}">Edit</button>
            <button type="button" class="btn btn-danger btn-sm" data-delete-ann="${escapeHtml(a.id)}">Delete</button>
          </div>
        </div>
      </div>`
    )
    .join('');
}

$('add-announcement-btn')?.addEventListener('click', () => {
  $('announcement-modal-title').textContent = 'New Announcement';
  $('announcement-form').reset();
  $('ann-id').value = '';
  $('ann-active').checked = true;
  openModal('announcement-modal');
});

$('announcements-list')?.addEventListener('change', async (e) => {
  const toggle = e.target.closest('[data-toggle-ann]');
  if (!toggle) return;
  try {
    const { error } = await supabase
      .from('announcements')
      .update({ is_active: toggle.checked })
      .eq('id', toggle.dataset.toggleAnn);
    if (error) throw error;
    await loadAllCmsData();
    showToast('Announcement status updated.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
});

$('announcements-list')?.addEventListener('click', async (e) => {
  const editBtn = e.target.closest('[data-edit-ann]');
  if (editBtn) {
    const ann = state.announcements.find((a) => a.id === editBtn.dataset.editAnn);
    if (!ann) return;
    $('announcement-modal-title').textContent = 'Edit Announcement';
    $('ann-id').value = ann.id;
    $('ann-title').value = ann.title || '';
    $('ann-message').value = ann.message || '';
    $('ann-type').value = ann.type || 'promo';
    $('ann-badge').value = ann.badge_label || '';
    $('ann-cta-label').value = ann.cta_label || '';
    $('ann-cta-url').value = ann.cta_url || '';
    $('ann-active').checked = Boolean(ann.is_active);
    openModal('announcement-modal');
    return;
  }

  const delBtn = e.target.closest('[data-delete-ann]');
  if (delBtn) {
    if (!window.confirm('Delete this announcement?')) return;
    try {
      const { error } = await supabase.from('announcements').delete().eq('id', delBtn.dataset.deleteAnn);
      if (error) throw error;
      await loadAllCmsData();
      showToast('Announcement deleted.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }
});

$('announcement-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('save-announcement-btn');
  setButtonBusy(btn, true);
  try {
    const id = $('ann-id').value;
    const payload = {
      title: $('ann-title').value.trim(),
      message: $('ann-message').value.trim(),
      type: $('ann-type').value,
      badge_label: $('ann-badge').value.trim() || 'Notice',
      cta_label: $('ann-cta-label').value.trim(),
      cta_url: $('ann-cta-url').value.trim(),
      is_active: $('ann-active').checked,
      updated_by: state.user?.id || null,
    };

    const query = id
      ? supabase.from('announcements').update(payload).eq('id', id)
      : supabase.from('announcements').insert(payload);

    const { error } = await query;
    if (error) throw error;
    closeModal('announcement-modal');
    await loadAllCmsData();
    showToast(`Announcement ${id ? 'updated' : 'published'}.`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    setButtonBusy(btn, false);
  }
});

// ============================================================================
// 7. SEO & OPEN GRAPH MANAGEMENT + ALT TEXT AUDITOR
// ============================================================================
function populateSeoPanel() {
  const s = state.businessSettings || {};
  $('seo-title').value = s.seo_title || '';
  $('seo-description').value = s.seo_description || '';
  $('seo-keywords').value = s.seo_keywords || '';
  $('seo-og-url').value = s.og_image_url || '';
  updateSeoPreview();
  renderAltAuditList();
}

function updateSeoPreview() {
  const title = $('seo-title').value;
  const desc = $('seo-description').value;
  const ogUrl = $('seo-og-url').value;

  const titleCount = $('seo-title-count');
  titleCount.textContent = `${title.length} / 60`;
  titleCount.classList.toggle('is-warn', title.length > 65);

  const descCount = $('seo-desc-count');
  descCount.textContent = `${desc.length} / 160`;
  descCount.classList.toggle('is-warn', desc.length > 165);

  $('serp-preview-title').textContent = title || 'New Auto Air Condition';
  $('serp-preview-desc').textContent = desc || 'Add a meta description…';
  $('og-preview-title').textContent = title || 'New Auto Air Condition';
  $('og-preview-img').src = resolveMediaUrl(ogUrl || '/og-image.jpg');
}

$('seo-title')?.addEventListener('input', updateSeoPreview);
$('seo-description')?.addEventListener('input', updateSeoPreview);
$('seo-og-url')?.addEventListener('input', updateSeoPreview);

$('seo-og-upload')?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    showToast('Optimizing and uploading Open Graph image…', 'info');
    const optimized = await optimizeImageForWeb(file, { maxWidth: 1200, maxHeight: 630 });
    const uploaded = await uploadFileToSupabaseWithProgress(optimized.file, 'og');
    $('seo-og-url').value = uploaded.publicUrl;
    updateSeoPreview();
    showToast('OG image uploaded. Click "Save SEO Settings" to publish.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
});

$('seo-pick-og-btn')?.addEventListener('click', () => {
  openMediaPicker((img) => {
    $('seo-og-url').value = img.image_url;
    updateSeoPreview();
  });
});

$('seo-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('save-seo-btn');
  setButtonBusy(btn, true);
  try {
    const { error } = await supabase
      .from('business_settings')
      .upsert(
        {
          id: 1,
          seo_title: $('seo-title').value.trim(),
          seo_description: $('seo-description').value.trim(),
          seo_keywords: $('seo-keywords').value.trim(),
          og_image_url: $('seo-og-url').value.trim(),
          updated_by: state.user?.id || null,
        },
        { onConflict: 'id' }
      );
    if (error) throw error;
    await loadAllCmsData();
    showToast('SEO & Open Graph settings saved.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    setButtonBusy(btn, false);
  }
});

function renderAltAuditList() {
  const list = $('alt-audit-list');
  if (!list) return;
  if (!state.galleryImages.length) {
    list.innerHTML = '<p class="empty-muted">No images in media library.</p>';
    return;
  }

  list.innerHTML = state.galleryImages
    .map(
      (img) => `
      <div class="alt-audit-row">
        <img src="${escapeHtml(resolveMediaUrl(img.image_url))}" alt="">
        <strong>${escapeHtml(img.title)}</strong>
        <input type="text" data-alt-input="${escapeHtml(img.id)}" value="${escapeHtml(img.alt_text || '')}" placeholder="Describe this image for SEO">
        <button type="button" class="btn btn-secondary btn-sm" data-save-alt="${escapeHtml(img.id)}">Save Alt</button>
      </div>`
    )
    .join('');
}

$('alt-audit-list')?.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-save-alt]');
  if (!btn) return;
  const id = btn.dataset.saveAlt;
  const input = document.querySelector(`[data-alt-input="${CSS.escape(id)}"]`);
  if (!input) return;

  setButtonBusy(btn, true, 'Saving…');
  try {
    const { error } = await supabase
      .from('gallery_images')
      .update({ alt_text: input.value.trim() })
      .eq('id', id);
    if (error) throw error;
    await loadAllCmsData();
    showToast('Image alt text updated.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    setButtonBusy(btn, false);
  }
});

// ============================================================================
// MEDIA PICKER MODAL
// ============================================================================
function openMediaPicker(onSelect) {
  state.pickerCallback = onSelect;
  const grid = $('picker-grid');
  if (!state.galleryImages.length) {
    grid.innerHTML = '<p class="empty-muted">No images in media library yet.</p>';
  } else {
    grid.innerHTML = state.galleryImages
      .map(
        (img) => `
        <button type="button" class="picker-item" data-pick-id="${escapeHtml(img.id)}">
          <img src="${escapeHtml(resolveMediaUrl(img.image_url))}" alt="">
          <span>${escapeHtml(img.title)}</span>
        </button>`
      )
      .join('');
  }
  openModal('picker-modal');
}

$('picker-grid')?.addEventListener('click', (e) => {
  const item = e.target.closest('[data-pick-id]');
  if (!item) return;
  const img = state.galleryImages.find((g) => g.id === item.dataset.pickId);
  if (img && state.pickerCallback) {
    state.pickerCallback(img);
  }
  closeModal('picker-modal');
});

// ============================================================================
// INIT
// ============================================================================
verifyAdminSession();
