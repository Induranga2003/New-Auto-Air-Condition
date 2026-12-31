import { getSupabaseClient, isSupabaseConfigured } from './supabase-client.js';
import { resolveMediaUrl } from './asset-resolver.js';
import {
  buildHoursSummary,
  evaluateCurrentStatus,
  formatDateReadable,
  formatTime12h,
} from './hours-utils.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toTelHref(phone) {
  const digits = String(phone || '').replace(/[^\d+]/g, '');
  if (!digits) return 'tel:+94776635799';
  if (digits.startsWith('+')) return `tel:${digits}`;
  if (digits.startsWith('0')) return `tel:+94${digits.slice(1)}`;
  return `tel:+${digits}`;
}

function setMetaContent(selector, value) {
  if (!value) return;
  const el = document.querySelector(selector);
  if (el) el.setAttribute('content', value);
}

/**
 * Hydrates public pages with live CMS data from Supabase.
 * Falls back silently to the static HTML if Supabase is not configured or unreachable.
 */
export async function hydratePublicCms(hooks = {}) {
  if (!isSupabaseConfigured()) return null;
  const supabase = getSupabaseClient();
  if (!supabase) return null;

  try {
    const [settingsRes, hoursRes, homepageRes, servicesRes, galleryRes, annRes] = await Promise.all([
      supabase.from('business_settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('business_hours').select('*').order('sort_order', { ascending: true }),
      supabase.from('homepage_content').select('*').eq('id', 1).maybeSingle(),
      supabase.from('services').select('*').eq('is_visible', true).order('display_order', { ascending: true }),
      supabase.from('gallery_images').select('*').eq('is_published', true).order('display_order', { ascending: true }),
      supabase.from('announcements').select('*').eq('is_active', true).order('priority', { ascending: false }),
    ]);

    const settings = settingsRes.data;
    const hours = hoursRes.data || [];
    const homepage = homepageRes.data;
    const services = servicesRes.data || [];
    const gallery = galleryRes.data || [];
    const announcements = annRes.data || [];

    if (settings) {
      applyBusinessSettings(settings, hours, hooks);
      applySeoMetadata(settings, services);
      renderAnnouncementBanners(settings, announcements);
    }

    if (homepage && isHomePage()) {
      applyHomepageContent(homepage);
    }

    if (services.length && isHomePage()) {
      applyServicesSection(services, hooks);
    }

    const galleryItems = gallery.filter((g) => g.placement === 'gallery');
    if (galleryItems.length && isHomePage()) {
      applyGallerySection(galleryItems, hooks);
    }

    return { settings, hours, homepage, services, gallery, announcements };
  } catch (err) {
    console.warn('CMS hydration skipped (using static fallback):', err?.message || err);
    return null;
  }
}

function isHomePage() {
  return Boolean(document.getElementById('hero-cms-root') || document.querySelector('section.hero#home'));
}

function applyBusinessSettings(settings, hours, hooks) {
  const fullAddress = [settings.address_line, settings.city, settings.country].filter(Boolean).join(', ');
  const shortAddress = [settings.address_line, settings.city].filter(Boolean).join(', ');
  const hoursSummary = buildHoursSummary(hours, settings);
  const liveStatus = evaluateCurrentStatus(hours, settings);
  const primaryTel = toTelHref(settings.phone_primary);
  const secondaryTel = toTelHref(settings.phone_secondary);
  const waDigits = String(settings.whatsapp_number || '94776635799').replace(/\D/g, '');
  const mapsUrl = settings.google_maps_url || '';

  if (typeof hooks.onBusinessConfig === 'function') {
    hooks.onBusinessConfig({
      whatsappNumber: waDigits,
      settings,
      hours,
      liveStatus,
      hoursSummary,
    });
  }

  // Top bar
  const topLeft = document.querySelector('.top-bar-left');
  if (topLeft) {
    const statusClass = liveStatus.isOpen ? 'is-open' : 'is-closed';
    topLeft.innerHTML = `
      <span>${escapeHtml(fullAddress)}</span>
      <span class="top-sep" aria-hidden="true">|</span>
      <span>${escapeHtml(hoursSummary)}</span>
      <span class="cms-status-badge ${statusClass}">${escapeHtml(liveStatus.label)}</span>
    `;
  }

  const topRightLinks = document.querySelectorAll('.top-bar-right a');
  if (topRightLinks.length >= 3) {
    if (mapsUrl) topRightLinks[0].href = mapsUrl;
    topRightLinks[1].href = primaryTel;
    topRightLinks[1].textContent = settings.phone_primary;
    if (settings.phone_secondary) {
      topRightLinks[2].href = secondaryTel;
      topRightLinks[2].textContent = settings.phone_secondary;
      topRightLinks[2].hidden = false;
    } else {
      topRightLinks[2].hidden = true;
    }
  }

  // Header & mobile nav phone/WhatsApp links
  const headerCall = document.querySelector('.header-call');
  if (headerCall) {
    headerCall.href = primaryTel;
    const numSpan = headerCall.querySelector('.header-call-number');
    if (numSpan) numSpan.textContent = settings.phone_primary;
  }

  document.querySelectorAll('a[href^="https://wa.me/"]').forEach((link) => {
    try {
      const url = new URL(link.href);
      if (link.id === 'booking-wa-link') return;
      url.pathname = `/${waDigits}`;
      link.href = url.toString();
    } catch {
      // ignore malformed href
    }
  });

  const navMobileHours = document.querySelector('.nav-mobile-hours span');
  if (navMobileHours) navMobileHours.textContent = hoursSummary;

  const navMobileCall = document.querySelector('.nav-mobile-btns .button-dark');
  if (navMobileCall) {
    navMobileCall.href = primaryTel;
    navMobileCall.textContent = `Call ${settings.phone_primary}`;
  }

  // Mobile bottom bar
  const mobileBarLinks = document.querySelectorAll('.mobile-bottom-bar a');
  if (mobileBarLinks[0]) mobileBarLinks[0].href = primaryTel;
  if (mobileBarLinks[2] && mapsUrl) mobileBarLinks[2].href = mapsUrl;

  // Hero bottom meta bar
  const heroMetaSpans = document.querySelectorAll('.hero-meta span');
  if (heroMetaSpans.length >= 2) {
    heroMetaSpans[0].textContent = `${shortAddress} · ${liveStatus.label} (${liveStatus.detail})`;
    heroMetaSpans[1].textContent = hoursSummary;
  }

  // Booking help card hours
  const bookingHelpHours = document.querySelector('.booking-help-hours');
  if (bookingHelpHours) {
    const monToSat = hours.filter((h) => h.day_of_week >= 1 && h.day_of_week <= 6 && h.is_open);
    const sampleOpen = monToSat[0] ? formatTime12h(monToSat[0].open_time) : '8:30 AM';
    const sampleClose = monToSat[0] ? formatTime12h(monToSat[0].close_time) : '5:00 PM';
    const closedNotes = [];
    if (settings.closed_on_sundays) closedNotes.push('Sundays');
    if (settings.closed_on_poya_days) closedNotes.push('Poya Days');

    const strongEl = bookingHelpHours.querySelector('strong');
    const smallEl = bookingHelpHours.querySelector('small');
    if (strongEl) {
      strongEl.textContent = monToSat.length
        ? `${hoursSummary.split('·')[0].trim()}`
        : `${sampleOpen} – ${sampleClose}`;
    }
    if (smallEl) {
      smallEl.textContent = settings.temp_closed
        ? (settings.temp_closure_title || 'Temporarily closed — check notice above')
        : (closedNotes.length ? `Closed on ${closedNotes.join(' & ')}` : liveStatus.detail);
    }
  }

  const bookingCallLink = document.querySelector('.booking-help-links a[href^="tel:"]');
  if (bookingCallLink) {
    bookingCallLink.href = primaryTel;
    bookingCallLink.textContent = `Call ${settings.phone_primary}`;
  }

  // Contact section (#contact on index.html or contact/index.html)
  const contactDetails = document.querySelector('.contact-details');
  if (contactDetails) {
    const blocks = contactDetails.querySelectorAll(':scope > div');
    if (blocks[0]) {
      const telLinks = blocks[0].querySelectorAll('a');
      if (telLinks[0]) {
        telLinks[0].href = primaryTel;
        telLinks[0].textContent = settings.phone_primary;
      }
      if (telLinks[1]) {
        if (settings.phone_secondary) {
          telLinks[1].href = secondaryTel;
          telLinks[1].textContent = settings.phone_secondary;
          telLinks[1].hidden = false;
        } else {
          telLinks[1].hidden = true;
        }
      }
    }
    if (blocks[1]) {
      const p = blocks[1].querySelector('p');
      if (p) {
        p.innerHTML = `${escapeHtml(settings.address_line)},<br>${escapeHtml(settings.city)}, ${escapeHtml(settings.country)}.`;
      }
    }
    if (blocks[2]) {
      const p = blocks[2].querySelector('p');
      if (p) {
        p.innerHTML = renderDetailedHoursHtml(hours, settings);
      }
    }
    if (blocks[3] && settings.email) {
      const mailLink = blocks[3].querySelector('a');
      if (mailLink) {
        mailLink.href = `mailto:${settings.email}`;
        mailLink.textContent = settings.email;
      }
    }
  }

  const directionsBtn = document.querySelector('.contact-actions-row a[href*="google.com/maps"]');
  if (directionsBtn && mapsUrl) directionsBtn.href = mapsUrl;

  const mapIframe = document.querySelector('.map-frame iframe');
  if (mapIframe && settings.google_maps_embed_url) {
    mapIframe.src = settings.google_maps_embed_url;
  }

  // Footer
  const footerBrandP = document.querySelector('.footer-brand p');
  if (footerBrandP && settings.business_name) {
    footerBrandP.textContent = `${settings.business_name} in ${settings.city} with ${settings.years_experience || '30+'} years experience. Serving ${settings.service_areas || 'Gampaha & surrounding areas'}.`;
  }

  const footerCall = document.querySelector('.footer-btn-primary');
  if (footerCall) {
    footerCall.href = primaryTel;
    footerCall.textContent = `Call ${settings.phone_primary}`;
  }
  const footerDir = document.querySelector('.footer-actions a[href*="google.com/maps"]');
  if (footerDir && mapsUrl) footerDir.href = mapsUrl;

  const footerContactItems = document.querySelectorAll('.footer-contact-list li');
  if (footerContactItems[0]) {
    const span = footerContactItems[0].querySelector('span:last-child');
    if (span) span.textContent = fullAddress;
  }
  if (footerContactItems[1]) {
    const links = footerContactItems[1].querySelectorAll('a');
    if (links[0]) {
      links[0].href = primaryTel;
      links[0].textContent = settings.phone_primary;
    }
    if (links[1]) {
      if (settings.phone_secondary) {
        links[1].href = secondaryTel;
        links[1].textContent = settings.phone_secondary;
        links[1].hidden = false;
      } else {
        links[1].hidden = true;
      }
    }
  }
  if (footerContactItems[2] && settings.email) {
    const mail = footerContactItems[2].querySelector('a');
    if (mail) {
      mail.href = `mailto:${settings.email}`;
      mail.textContent = settings.email;
    }
  }
  if (footerContactItems[3]) {
    const span = footerContactItems[3].querySelector('span:last-child');
    if (span) span.innerHTML = renderDetailedHoursHtml(hours, settings, true);
  }

  const footerBottomLinks = document.querySelectorAll('.footer-bottom-links a');
  if (footerBottomLinks[0] && settings.google_reviews_url) footerBottomLinks[0].href = settings.google_reviews_url;
  if (footerBottomLinks[1] && settings.facebook_url) footerBottomLinks[1].href = settings.facebook_url;
}

function renderDetailedHoursHtml(hours, settings, isFooter = false) {
  const summary = buildHoursSummary(hours, settings);
  const parts = summary.split('·').map((s) => s.trim()).filter(Boolean);
  if (parts.length <= 1) return escapeHtml(summary);
  const closedClass = isFooter ? 'footer-closed' : 'cms-closed-note';
  return `${escapeHtml(parts[0])}<br><span class="${closedClass}">${escapeHtml(parts.slice(1).join(' · '))}</span>`;
}

function renderAnnouncementBanners(settings, announcements) {
  const existing = document.getElementById('cms-notice-stack');
  if (existing) existing.remove();

  const items = [];
  if (settings.temp_closed) {
    const until = settings.temp_closure_until ? ` Reopening ${formatDateReadable(settings.temp_closure_until)}.` : '';
    items.push({
      kind: 'closure',
      badge: 'Temporary Closure',
      title: settings.temp_closure_title || 'Workshop Temporarily Closed',
      message: `${settings.temp_closure_message || 'We are temporarily closed.'}${until}`,
      ctaLabel: '',
      ctaUrl: '',
    });
  }

  const nowMs = Date.now();
  announcements.forEach((a) => {
    if (a.starts_at && new Date(a.starts_at).getTime() > nowMs) return;
    if (a.ends_at && new Date(a.ends_at).getTime() < nowMs) return;
    if (!a.show_on_banner) return;
    items.push({
      kind: a.type || 'promo',
      badge: a.badge_label || 'Notice',
      title: a.title,
      message: a.message,
      ctaLabel: a.cta_label,
      ctaUrl: a.cta_url,
    });
  });

  if (!items.length) return;

  const header = document.querySelector('.site-header');
  if (!header) return;

  const stack = document.createElement('div');
  stack.id = 'cms-notice-stack';
  stack.className = 'cms-notice-stack';
  stack.innerHTML = items
    .map(
      (item) => `
      <div class="cms-notice-bar is-${escapeHtml(item.kind)}" role="region" aria-label="${escapeHtml(item.badge)}">
        <div class="container cms-notice-inner">
          <div class="cms-notice-text">
            <span class="cms-notice-badge">${escapeHtml(item.badge)}</span>
            <strong>${escapeHtml(item.title)}</strong>
            <span>${escapeHtml(item.message)}</span>
          </div>
          ${item.ctaLabel && item.ctaUrl ? `<a class="cms-notice-cta" href="${escapeHtml(item.ctaUrl)}">${escapeHtml(item.ctaLabel)} &rarr;</a>` : ''}
        </div>
      </div>`
    )
    .join('');

  header.appendChild(stack);
}

function applyHomepageContent(hp) {
  const heroSection = document.querySelector('section.hero#home');
  if (heroSection) {
    const img = heroSection.querySelector('.hero-image');
    if (img && hp.hero_banner_url) {
      img.src = resolveMediaUrl(hp.hero_banner_url, img.src);
      if (hp.hero_banner_alt) img.alt = hp.hero_banner_alt;
    }
    const eyebrow = heroSection.querySelector('.hero-content .eyebrow');
    if (eyebrow && hp.hero_eyebrow) eyebrow.textContent = hp.hero_eyebrow;

    const h1 = heroSection.querySelector('.hero-content h1');
    if (h1 && hp.hero_heading) {
      h1.innerHTML = `${escapeHtml(hp.hero_heading)} ${hp.hero_heading_accent ? `<em>${escapeHtml(hp.hero_heading_accent)}</em>` : ''}`;
    }

    const copy = heroSection.querySelector('.hero-copy');
    if (copy && hp.hero_description) copy.textContent = hp.hero_description;

    const actions = heroSection.querySelector('.hero-actions');
    if (actions) {
      const links = actions.querySelectorAll('a');
      if (links[0] && hp.hero_primary_cta_label) {
        links[0].innerHTML = `${escapeHtml(hp.hero_primary_cta_label)} <span>&rarr;</span>`;
        if (hp.hero_primary_cta_href) links[0].href = hp.hero_primary_cta_href;
      }
      if (links[1] && hp.hero_secondary_cta_label) {
        links[1].innerHTML = `${escapeHtml(hp.hero_secondary_cta_label)} <span>&rarr;</span>`;
        if (hp.hero_secondary_cta_href) links[1].href = hp.hero_secondary_cta_href;
      }
      if (links[2] && hp.hero_explore_label) {
        links[2].textContent = hp.hero_explore_label;
      }
    }
  }

  const aboutSection = document.getElementById('about');
  if (aboutSection) {
    const h2 = aboutSection.querySelector('h2');
    const p = aboutSection.querySelector('.intro-detail p');
    if (h2 && hp.about_heading) h2.textContent = hp.about_heading;
    if (p && hp.about_description) p.textContent = hp.about_description;
  }

  const servicesSection = document.getElementById('services');
  if (servicesSection) {
    const h2 = servicesSection.querySelector('.section-heading h2');
    const p = servicesSection.querySelector('.section-heading > p:last-child');
    if (h2 && hp.services_heading) h2.textContent = hp.services_heading;
    if (p && hp.services_description) p.textContent = hp.services_description;
  }

  const featureSection = document.querySelector('section.feature');
  if (featureSection) {
    const img = featureSection.querySelector('.feature-image-wrap img');
    if (img && hp.feature_image_url) {
      img.src = resolveMediaUrl(hp.feature_image_url, img.src);
      if (hp.feature_image_alt) img.alt = hp.feature_image_alt;
    }
    const caption = featureSection.querySelector('.image-caption');
    if (caption && hp.feature_image_caption) caption.textContent = hp.feature_image_caption;
    const h2 = featureSection.querySelector('.feature-copy h2');
    const p = featureSection.querySelector('.feature-copy > p:not(.eyebrow)');
    if (h2 && hp.feature_heading) h2.textContent = hp.feature_heading;
    if (p && hp.feature_description) p.textContent = hp.feature_description;
  }

  const gallerySection = document.getElementById('gallery');
  if (gallerySection) {
    const h2 = gallerySection.querySelector('.section-heading h2');
    const p = gallerySection.querySelector('.section-heading > p:last-child');
    if (h2 && hp.gallery_heading) h2.textContent = hp.gallery_heading;
    if (p && hp.gallery_description) p.textContent = hp.gallery_description;
  }

  const areaSection = document.querySelector('section.area');
  if (areaSection) {
    const h2 = areaSection.querySelector('h2');
    const p = areaSection.querySelector('.area-grid > p');
    if (h2 && hp.area_heading) h2.textContent = hp.area_heading;
    if (p && hp.area_description) p.textContent = hp.area_description;
  }
}

function applyServicesSection(services, hooks) {
  const list = document.querySelector('#services .service-list');
  if (list) {
    list.innerHTML = services
      .map((svc, idx) => {
        const num = String(idx + 1).padStart(2, '0');
        const href = svc.page_url && svc.page_url.trim()
          ? svc.page_url.trim()
          : `#booking`;
        const priceText = svc.price_label || (svc.price_amount ? `LKR ${Number(svc.price_amount).toLocaleString()}` : '');
        return `
        <a href="${escapeHtml(href)}" class="service-row" data-cms-service="${escapeHtml(svc.whatsapp_service_name || svc.title)}">
          <span class="service-number">${num}</span>
          <span>
            <strong>${escapeHtml(svc.title)} ${priceText ? `<em class="service-price-tag">${escapeHtml(priceText)}</em>` : ''}</strong>
            <small>${escapeHtml(svc.short_description)}</small>
          </span>
          <span class="service-arrow" aria-hidden="true">&#8599;</span>
        </a>`;
      })
      .join('');
  }

  // Also sync booking form service radio buttons so new services can be selected
  const choiceGrid = document.querySelector('#booking-form .choice-grid');
  if (choiceGrid) {
    const currentChecked = choiceGrid.querySelector('input[name="service"]:checked')?.value;
    const pills = services.map((svc) => {
      const val = svc.whatsapp_service_name || svc.title;
      const checked = currentChecked && currentChecked.toLowerCase() === val.toLowerCase() ? 'checked' : '';
      return `<label class="choice-pill"><input type="radio" name="service" value="${escapeHtml(val)}" ${checked}><span>${escapeHtml(svc.title)}</span></label>`;
    });
    pills.push('<label class="choice-pill"><input type="radio" name="service" value="A/C maintenance / other inquiry"><span>Maintenance / other</span></label>');
    choiceGrid.innerHTML = pills.join('');

    if (typeof hooks.onServicesUpdated === 'function') {
      hooks.onServicesUpdated();
    }
  }
}

function applyGallerySection(items, hooks) {
  const grid = document.getElementById('gallery-grid');
  if (!grid) return;

  const categoryLabels = {
    vehicles: 'Vehicles',
    refill: 'Gas Refill',
    repairs: 'Repairs',
    banner: 'Workshop',
    service: 'Service',
    other: 'Workshop',
  };

  grid.innerHTML = items
    .map((item) => {
      const src = resolveMediaUrl(item.image_url);
      const badge = categoryLabels[item.category] || 'Workshop';
      return `
      <figure class="gallery-card" data-category="${escapeHtml(item.category)}" tabindex="0" data-title="${escapeHtml(item.title)}" data-desc="${escapeHtml(item.description || '')}">
        <img src="${escapeHtml(src)}" alt="${escapeHtml(item.alt_text || item.title)}" loading="lazy" decoding="async">
        <figcaption><span>${escapeHtml(badge)}</span><strong>${escapeHtml(item.title)}</strong></figcaption>
      </figure>`;
    })
    .join('');

  if (typeof hooks.onGalleryUpdated === 'function') {
    hooks.onGalleryUpdated();
  }
}

function applySeoMetadata(settings, services) {
  if (isHomePage()) {
    if (settings.seo_title) {
      document.title = settings.seo_title;
      setMetaContent('meta[property="og:title"]', settings.seo_title);
      setMetaContent('meta[name="twitter:title"]', settings.seo_title);
    }
    if (settings.seo_description) {
      setMetaContent('meta[name="description"]', settings.seo_description);
      setMetaContent('meta[property="og:description"]', settings.seo_description);
      setMetaContent('meta[name="twitter:description"]', settings.seo_description);
    }
    if (settings.seo_keywords) {
      setMetaContent('meta[name="keywords"]', settings.seo_keywords);
    }
    if (settings.og_image_url) {
      setMetaContent('meta[property="og:image"]', resolveMediaUrl(settings.og_image_url));
    }
    return;
  }

  // On service detail pages, match slug in pathname to update per-service SEO if customized
  const path = window.location.pathname;
  const matched = services.find((s) => s.slug && path.includes(s.slug));
  if (matched) {
    if (matched.seo_title) {
      document.title = matched.seo_title;
      setMetaContent('meta[property="og:title"]', matched.seo_title);
    }
    if (matched.seo_description) {
      setMetaContent('meta[name="description"]', matched.seo_description);
      setMetaContent('meta[property="og:description"]', matched.seo_description);
    }
  }
  if (settings.og_image_url) {
    setMetaContent('meta[property="og:image"]', resolveMediaUrl(settings.og_image_url));
  }
}
