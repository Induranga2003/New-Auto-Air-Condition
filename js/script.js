import { hydratePublicCms } from './cms-public.js';
import { initPublicAnalytics } from './analytics-tracker.js';

let whatsappNumber = '94776635799';
let cmsHoursConfig = {
  closedOnSundays: true,
  nextPoyaDate: null,
  tempClosed: false,
  tempClosureTitle: '',
};

/* ==========================================================================
   MOBILE NAVIGATION DRAWER
   ========================================================================== */
const menuButton = document.querySelector('.menu-toggle');
const navigation = document.querySelector('.site-nav');

function closeMenu() {
  if (!menuButton || !navigation) return;
  navigation.classList.remove('open');
  menuButton.setAttribute('aria-expanded', 'false');
}

if (menuButton && navigation) {
  menuButton.addEventListener('click', () => {
    const isOpen = navigation.classList.toggle('open');
    menuButton.setAttribute('aria-expanded', String(isOpen));
  });

  navigation.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', closeMenu);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeMenu();
  });

  document.addEventListener('click', (event) => {
    if (navigation.classList.contains('open') && !navigation.contains(event.target) && !menuButton.contains(event.target)) {
      closeMenu();
    }
  });
}

/* ==========================================================================
   CURRENT YEAR
   ========================================================================== */
const yearEl = document.getElementById('current-year');
if (yearEl) yearEl.textContent = String(new Date().getFullYear());

/* ==========================================================================
   SRI LANKA LOCAL DATE HELPERS (Asia/Colombo)
   ========================================================================== */
function getColomboNowParts() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const dateStr = `${map.year}-${map.month}-${map.day}`;
  const hour = parseInt(map.hour, 10);
  const minute = parseInt(map.minute, 10);
  return { dateStr, totalMinutes: hour * 60 + minute };
}

function addDays(isoDate, days) {
  const date = new Date(`${isoDate}T00:00:00`);
  date.setDate(date.getDate() + days);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDayOfWeek(isoDate) {
  return new Date(`${isoDate}T00:00:00`).getDay();
}

/* ==========================================================================
   GUIDED WHATSAPP BOOKING FORM
   ========================================================================== */
const bookingForm = document.getElementById('booking-form');
const bookingConfirmation = document.getElementById('booking-confirmation');
const bookingDateInput = document.getElementById('booking-date');
const bookingNoteInput = document.getElementById('booking-note');
const errorSummary = document.getElementById('booking-error-summary');
const previewText = document.getElementById('booking-preview-text');
const waDirectLink = document.getElementById('booking-wa-link');
const copyBtn = document.getElementById('booking-copy-btn');
const editBtn = document.getElementById('booking-edit-btn');
const quickDateButtons = document.querySelectorAll('.quick-date-btn');
const symptomChips = document.querySelectorAll('.symptom-chip');

function setFieldError(id, inputEl, message) {
  const errorEl = document.getElementById(id);
  if (errorEl) errorEl.textContent = message;
  if (inputEl) inputEl.setAttribute('aria-invalid', 'true');
}

function clearFieldError(id, inputEl) {
  const errorEl = document.getElementById(id);
  if (errorEl) errorEl.textContent = '';
  if (inputEl) inputEl.removeAttribute('aria-invalid');
}

function syncQuickDateButtons() {
  if (!bookingDateInput) return;
  const val = bookingDateInput.value;
  quickDateButtons.forEach((btn) => {
    btn.classList.toggle('is-selected', Boolean(val) && btn.dataset.dateValue === val);
  });
}

if (bookingDateInput) {
  const { dateStr: todayIso, totalMinutes } = getColomboNowParts();
  bookingDateInput.min = todayIso;

  const isTodaySunday = getDayOfWeek(todayIso) === 0;
  const isPastCutoff = totalMinutes >= 16 * 60 + 30;

  let nextOpenIso = addDays(todayIso, 1);
  if (getDayOfWeek(nextOpenIso) === 0) nextOpenIso = addDays(nextOpenIso, 1);

  let daysUntilSat = (6 - getDayOfWeek(todayIso) + 7) % 7;
  if (daysUntilSat === 0 && isPastCutoff) daysUntilSat = 7;
  const saturdayIso = addDays(todayIso, daysUntilSat);

  quickDateButtons.forEach((btn) => {
    const kind = btn.dataset.quickDate;
    if (kind === 'today') {
      if (isTodaySunday || isPastCutoff) {
        btn.disabled = true;
        btn.title = isTodaySunday ? 'Closed on Sundays' : 'Past today’s booking hours';
      } else {
        btn.dataset.dateValue = todayIso;
      }
    } else if (kind === 'next') {
      btn.dataset.dateValue = nextOpenIso;
    } else if (kind === 'saturday') {
      btn.dataset.dateValue = saturdayIso;
    }

    btn.addEventListener('click', () => {
      if (btn.disabled || !btn.dataset.dateValue) return;
      bookingDateInput.value = btn.dataset.dateValue;
      clearFieldError('booking-date-error', bookingDateInput);
      if (errorSummary) errorSummary.hidden = true;
      syncQuickDateButtons();
    });
  });

  bookingDateInput.addEventListener('change', () => {
    syncQuickDateButtons();
    if (!bookingDateInput.value) return;
    if (getDayOfWeek(bookingDateInput.value) === 0 && cmsHoursConfig.closedOnSundays) {
      setFieldError(
        'booking-date-error',
        bookingDateInput,
        'The workshop is closed on Sundays. Please pick Monday–Saturday or tap "Next Open Day".'
      );
    } else if (cmsHoursConfig.nextPoyaDate && bookingDateInput.value === cmsHoursConfig.nextPoyaDate) {
      setFieldError(
        'booking-date-error',
        bookingDateInput,
        'The workshop is closed on this Poya Day. Please choose another date.'
      );
    } else {
      clearFieldError('booking-date-error', bookingDateInput);
    }
  });
}

// Pre-select service from URL query (?service=...) when arriving from service detail pages
const urlParams = new URLSearchParams(window.location.search);
const preselectedService = urlParams.get('service');
if (preselectedService && bookingForm) {
  const match = Array.from(bookingForm.querySelectorAll('input[name="service"]')).find(
    (radio) => radio.value.toLowerCase() === preselectedService.toLowerCase()
  );
  if (match) match.checked = true;
}

// Symptom quick-tap chips
symptomChips.forEach((chip) => {
  chip.addEventListener('click', () => {
    if (!bookingNoteInput) return;
    const text = chip.dataset.symptom;
    const currentLines = bookingNoteInput.value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const existingIdx = currentLines.findIndex((item) => item.toLowerCase() === text.toLowerCase());
    if (existingIdx >= 0) {
      currentLines.splice(existingIdx, 1);
      chip.classList.remove('is-active');
    } else {
      currentLines.push(text);
      chip.classList.add('is-active');
    }
    bookingNoteInput.value = currentLines.join(', ');
  });
});

if (bookingForm) {
  const nameInput = document.getElementById('booking-name');
  const phoneInput = document.getElementById('booking-phone');
  const vehicleInput = document.getElementById('booking-vehicle');

  nameInput?.addEventListener('input', () => clearFieldError('booking-name-error', nameInput));
  phoneInput?.addEventListener('input', () => clearFieldError('booking-phone-error', phoneInput));
  vehicleInput?.addEventListener('input', () => clearFieldError('booking-vehicle-error', vehicleInput));
  bookingForm.querySelectorAll('input[name="service"]').forEach((radio) => {
    radio.addEventListener('change', () => clearFieldError('booking-service-error', null));
  });

  bookingForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (errorSummary) errorSummary.hidden = true;

    const selectedService = bookingForm.querySelector('input[name="service"]:checked')?.value || '';
    const selectedTime = bookingForm.querySelector('input[name="time"]:checked')?.value || 'No preference';
    const nameVal = nameInput?.value.trim() || '';
    const phoneVal = phoneInput?.value.trim() || '';
    const vehicleVal = vehicleInput?.value.trim() || '';
    const dateVal = bookingDateInput?.value || '';
    const noteVal = bookingNoteInput?.value.trim() || 'Not specified';

    const invalidTargets = [];

    if (!selectedService) {
      setFieldError('booking-service-error', null, 'Please select a service.');
      invalidTargets.push(bookingForm.querySelector('input[name="service"]'));
    } else {
      clearFieldError('booking-service-error', null);
    }

    if (nameVal.length < 2) {
      setFieldError('booking-name-error', nameInput, 'Please enter your name.');
      invalidTargets.push(nameInput);
    } else {
      clearFieldError('booking-name-error', nameInput);
    }

    const cleanedPhone = phoneVal.replace(/[\s\-().]/g, '');
    if (!/^\+?\d{9,15}$/.test(cleanedPhone)) {
      setFieldError('booking-phone-error', phoneInput, 'Enter a valid phone number (e.g. 077 123 4567).');
      invalidTargets.push(phoneInput);
    } else {
      clearFieldError('booking-phone-error', phoneInput);
    }

    if (vehicleVal.length < 2) {
      setFieldError('booking-vehicle-error', vehicleInput, 'Enter your vehicle make & model (e.g. Toyota Aqua).');
      invalidTargets.push(vehicleInput);
    } else {
      clearFieldError('booking-vehicle-error', vehicleInput);
    }

    if (!dateVal) {
      setFieldError('booking-date-error', bookingDateInput, 'Please choose a preferred date.');
      invalidTargets.push(bookingDateInput);
    } else if (getDayOfWeek(dateVal) === 0 && cmsHoursConfig.closedOnSundays) {
      setFieldError(
        'booking-date-error',
        bookingDateInput,
        'The workshop is closed on Sundays. Please pick Monday–Saturday.'
      );
      invalidTargets.push(bookingDateInput);
    } else if (cmsHoursConfig.nextPoyaDate && dateVal === cmsHoursConfig.nextPoyaDate) {
      setFieldError(
        'booking-date-error',
        bookingDateInput,
        'The workshop is closed on this Poya Day. Please choose another date.'
      );
      invalidTargets.push(bookingDateInput);
    } else {
      clearFieldError('booking-date-error', bookingDateInput);
    }

    if (invalidTargets.length > 0) {
      if (errorSummary) {
        errorSummary.textContent = `Please complete ${invalidTargets.length} required field${invalidTargets.length > 1 ? 's' : ''} highlighted below.`;
        errorSummary.hidden = false;
      }
      invalidTargets[0]?.focus();
      return;
    }

    const formattedDate = new Intl.DateTimeFormat('en-LK', {
      weekday: 'short',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(`${dateVal}T00:00:00`));

    const message = [
      'Hello New Auto Air Condition,',
      '',
      '*Workshop Booking Inquiry*',
      `Service: ${selectedService}`,
      `Name: ${nameVal}`,
      `Phone: ${phoneVal}`,
      `Vehicle: ${vehicleVal}`,
      `Preferred Date: ${formattedDate}`,
      `Preferred Time: ${selectedTime}`,
      `A/C Concern: ${noteVal}`,
      '',
      'Please let me know if this time is available.',
    ].join('\n');

    const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
    document.dispatchEvent(new CustomEvent('naac:booking-submitted', { detail: { service: selectedService } }));
    window.open(whatsappUrl, '_blank', 'noopener');

    if (previewText) previewText.textContent = message;
    if (waDirectLink) waDirectLink.href = whatsappUrl;
    if (bookingConfirmation) {
      bookingForm.hidden = true;
      bookingConfirmation.hidden = false;
    }
  });
}

if (copyBtn && previewText) {
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(previewText.textContent);
      copyBtn.textContent = 'Copied ✓';
      setTimeout(() => {
        copyBtn.textContent = 'Copy Message';
      }, 2200);
    } catch {
      copyBtn.textContent = 'Copy above text';
    }
  });
}

if (editBtn && bookingForm && bookingConfirmation) {
  editBtn.addEventListener('click', () => {
    bookingConfirmation.hidden = true;
    bookingForm.hidden = false;
  });
}

/* ==========================================================================
   FAQ ACCORDION
   ========================================================================== */
document.querySelectorAll('.faq-trigger').forEach((trigger) => {
  trigger.addEventListener('click', () => {
    const expanded = trigger.getAttribute('aria-expanded') === 'true';
    const panel = trigger.nextElementSibling;
    trigger.setAttribute('aria-expanded', String(!expanded));
    if (panel) panel.hidden = expanded;
  });
});

/* ==========================================================================
   WORKSHOP IMAGE GALLERY FILTERS & LIGHTBOX
   ========================================================================== */
const galleryFilterButtons = document.querySelectorAll('.gallery-filter');
const galleryGrid = document.getElementById('gallery-grid');
const lightbox = document.getElementById('gallery-lightbox');
const lightboxImg = document.getElementById('lightbox-img');
const lightboxTitle = document.getElementById('lightbox-title');
const lightboxDesc = document.getElementById('lightbox-desc');
const lightboxCount = document.getElementById('lightbox-count');
const lightboxClose = document.getElementById('lightbox-close');
const lightboxPrev = document.getElementById('lightbox-prev');
const lightboxNext = document.getElementById('lightbox-next');

function getGalleryCards() {
  return Array.from(document.querySelectorAll('#gallery-grid .gallery-card'));
}

let activeGalleryList = getGalleryCards();
let activeIndex = 0;
let lastGalleryTrigger = null;

function applyActiveGalleryFilter() {
  const activeBtn = document.querySelector('.gallery-filter.is-active');
  const filter = activeBtn?.dataset.filter || 'all';
  getGalleryCards().forEach((card) => {
    const hide = filter !== 'all' && card.dataset.category !== filter;
    card.classList.toggle('is-hidden', hide);
  });
}

galleryFilterButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    galleryFilterButtons.forEach((b) => {
      const selected = b === btn;
      b.classList.toggle('is-active', selected);
      b.setAttribute('aria-selected', String(selected));
    });
    applyActiveGalleryFilter();
  });
});

function renderLightboxAt(index) {
  if (!activeGalleryList.length || !lightboxImg) return;
  activeIndex = (index + activeGalleryList.length) % activeGalleryList.length;
  const card = activeGalleryList[activeIndex];
  const img = card.querySelector('img');
  lightboxImg.src = img?.currentSrc || img?.src || '';
  lightboxImg.alt = img?.alt || card.dataset.title || '';
  if (lightboxTitle) lightboxTitle.textContent = card.dataset.title || '';
  if (lightboxDesc) lightboxDesc.textContent = card.dataset.desc || '';
  if (lightboxCount) lightboxCount.textContent = `${activeIndex + 1} / ${activeGalleryList.length}`;
}

function openGalleryLightbox(card) {
  if (!lightbox) return;
  lastGalleryTrigger = card;
  activeGalleryList = getGalleryCards().filter((c) => !c.classList.contains('is-hidden'));
  const startIdx = Math.max(0, activeGalleryList.indexOf(card));
  renderLightboxAt(startIdx);
  lightbox.hidden = false;
  document.body.style.overflow = 'hidden';
  lightboxClose?.focus();
}

function closeGalleryLightbox() {
  if (!lightbox || lightbox.hidden) return;
  lightbox.hidden = true;
  document.body.style.overflow = '';
  lastGalleryTrigger?.focus();
}

galleryGrid?.addEventListener('click', (event) => {
  const card = event.target.closest('.gallery-card');
  if (card) openGalleryLightbox(card);
});

galleryGrid?.addEventListener('keydown', (event) => {
  const card = event.target.closest('.gallery-card');
  if (card && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    openGalleryLightbox(card);
  }
});

lightboxClose?.addEventListener('click', closeGalleryLightbox);
lightboxPrev?.addEventListener('click', () => renderLightboxAt(activeIndex - 1));
lightboxNext?.addEventListener('click', () => renderLightboxAt(activeIndex + 1));
lightbox?.addEventListener('click', (event) => {
  if (event.target === lightbox) closeGalleryLightbox();
});

document.addEventListener('keydown', (event) => {
  if (!lightbox || lightbox.hidden) return;
  if (event.key === 'Escape') closeGalleryLightbox();
  if (event.key === 'ArrowLeft') renderLightboxAt(activeIndex - 1);
  if (event.key === 'ArrowRight') renderLightboxAt(activeIndex + 1);
});

/* ==========================================================================
   LIVE CMS HYDRATION FROM SUPABASE
   ========================================================================== */
hydratePublicCms({
  onBusinessConfig: ({ whatsappNumber: waNum, settings }) => {
    if (waNum) whatsappNumber = waNum;
    if (settings) {
      cmsHoursConfig = {
        closedOnSundays: settings.closed_on_sundays !== false,
        nextPoyaDate: settings.next_poya_date || null,
        tempClosed: Boolean(settings.temp_closed),
        tempClosureTitle: settings.temp_closure_title || '',
      };
    }
  },
  onServicesUpdated: () => {
    bookingForm?.querySelectorAll('input[name="service"]').forEach((radio) => {
      radio.addEventListener('change', () => clearFieldError('booking-service-error', null));
    });
    if (preselectedService && bookingForm) {
      const match = Array.from(bookingForm.querySelectorAll('input[name="service"]')).find(
        (radio) => radio.value.toLowerCase() === preselectedService.toLowerCase()
      );
      if (match) match.checked = true;
    }
    document.querySelectorAll('#services .service-row').forEach((row) => {
      if (row.getAttribute('href') === '#booking') {
        row.addEventListener('click', () => {
          const svcName = row.dataset.cmsService;
          const match = Array.from(bookingForm?.querySelectorAll('input[name="service"]') || []).find(
            (r) => r.value.toLowerCase() === String(svcName || '').toLowerCase()
          );
          if (match) match.checked = true;
        });
      }
    });
  },
  onGalleryUpdated: () => {
    applyActiveGalleryFilter();
  },
});

initPublicAnalytics();
