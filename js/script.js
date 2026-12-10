const WHATSAPP_NUMBER = '94776635799';
const WORKSHOP_EMAIL = 'newautoaircondition@gmail.com';

/* ==========================================================================
   WORKSHOP LIVE HOURS (Asia/Colombo: Mon-Sat 08:30-17:00, Closed Sun & Poya)
   ========================================================================== */
function updateWorkshopStatus() {
    const pill = document.getElementById('workshopStatus');
    if (!pill) return;

    const textEl = pill.querySelector('.status-text');
    try {
        const now = new Date();
        const colomboParts = new Intl.DateTimeFormat('en-US', {
            timeZone: 'Asia/Colombo',
            weekday: 'short',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
        }).formatToParts(now);

        const partMap = Object.fromEntries(colomboParts.map((p) => [p.type, p.value]));
        const day = partMap.weekday;
        const hour = parseInt(partMap.hour, 10);
        const minute = parseInt(partMap.minute, 10);
        const totalMinutes = hour * 60 + minute;

        const isSunday = day === 'Sun';
        const isOpen = !isSunday && totalMinutes >= 8 * 60 + 30 && totalMinutes < 17 * 60;

        pill.classList.toggle('is-open', isOpen);
        pill.classList.toggle('is-closed', !isOpen);
        textEl.textContent = isOpen
            ? 'Open Now · Closes 5:00 PM (Excl. Poya Days)'
            : 'Closed Now · Mon–Sat 8:30 AM – 5:00 PM';
    } catch {
        textEl.textContent = 'Mon–Sat · 8:30 AM – 5:00 PM';
    }
}

/* ==========================================================================
   MOBILE NAVIGATION DRAWER
   ========================================================================== */
const hamburger = document.getElementById('hamburger');
const navLinks = document.getElementById('navLinks');
const navOverlay = document.getElementById('navOverlay');
const navAnchors = document.querySelectorAll('.nav-link');

function setMobileMenuState(open) {
    if (!hamburger || !navLinks) return;
    hamburger.classList.toggle('active', open);
    hamburger.setAttribute('aria-expanded', String(open));
    hamburger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    navLinks.classList.toggle('open', open);
    if (navOverlay) navOverlay.classList.toggle('active', open);
    document.body.classList.toggle('nav-open', open);
}

if (hamburger) {
    hamburger.addEventListener('click', () => {
        const isOpen = navLinks.classList.contains('open');
        setMobileMenuState(!isOpen);
    });
}

if (navOverlay) {
    navOverlay.addEventListener('click', () => setMobileMenuState(false));
}

navAnchors.forEach((link) => {
    link.addEventListener('click', () => setMobileMenuState(false));
});

/* ==========================================================================
   ACTIVE NAV & BACK TO TOP ON SCROLL
   ========================================================================== */
const backToTop = document.getElementById('backToTop');
const trackedSections = document.querySelectorAll('main section[id]');

function onScrollUpdate() {
    if (backToTop) {
        backToTop.classList.toggle('visible', window.scrollY > 480);
    }

    const scrollPos = window.scrollY + 140;
    trackedSections.forEach((section) => {
        const top = section.offsetTop;
        const height = section.offsetHeight;
        const id = section.getAttribute('id');

        if (scrollPos >= top && scrollPos < top + height) {
            navAnchors.forEach((link) => {
                link.classList.toggle('active', link.getAttribute('href') === `#${id}`);
            });
        }
    });
}

window.addEventListener('scroll', onScrollUpdate, { passive: true });

/* ==========================================================================
   SCROLL REVEAL
   ========================================================================== */
const revealNodes = document.querySelectorAll('[data-reveal]');
if ('IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver(
        (entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('revealed');
                    revealObserver.unobserve(entry.target);
                }
            });
        },
        { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
    );
    revealNodes.forEach((el) => revealObserver.observe(el));
} else {
    revealNodes.forEach((el) => el.classList.add('revealed'));
}

/* ==========================================================================
   SERVICE CARD -> PREFILL INQUIRY FORM
   ========================================================================== */
const serviceSelect = document.getElementById('serviceType');
const contactSection = document.getElementById('contact');
const customerNameInput = document.getElementById('customerName');

document.querySelectorAll('.btn-book-service').forEach((btn) => {
    btn.addEventListener('click', () => {
        const selected = btn.dataset.service;
        const form = document.getElementById('contactForm');
        const successState = document.getElementById('formSuccessState');

        if (successState && !successState.hidden && form) {
            successState.hidden = true;
            form.hidden = false;
        }

        if (serviceSelect && selected) {
            serviceSelect.value = selected;
            clearFieldError(serviceSelect);
        }

        if (contactSection) {
            contactSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }

        if (customerNameInput) {
            setTimeout(() => customerNameInput.focus({ preventScroll: true }), 450);
        }
    });
});

/* ==========================================================================
   BEFORE & AFTER COMPARISON TABS
   ========================================================================== */
const beforeAfterCases = {
    condenser: {
        beforeTitle: 'Dust-Clogged Condenser & Weak Traffic Cooling',
        beforeDesc:
            'Built-up road dust and grime blocked airflow across the condenser fins, causing high system pressure and warm air whenever the vehicle slowed down.',
        beforeItems: [
            'Restricted airflow through front condenser core',
            'Elevated high-side head pressure at idle',
            'Weak cabin cooling during midday traffic'
        ],
        afterTitle: 'Cleared Condenser Fins & Steady Cold Airflow',
        afterDesc:
            'Fin-safe condenser cleaning removed trapped debris, checked fan performance, and restored normal operating pressures even while idling in heat.',
        afterItems: [
            'Full unobstructed airflow across condenser fins',
            'Balanced high & low refrigerant pressures',
            'Crisp cold air maintained in city driving'
        ]
    },
    evaporator: {
        beforeTitle: 'Corroded Evaporator Core, Leaks & Musty Odour',
        beforeDesc:
            'Moisture and trapped dust corroded the dashboard evaporator coil, causing repeated gas loss and stale, damp airflow from the cabin vents.',
        beforeItems: [
            'Gradual refrigerant leak inside dashboard housing',
            'Unpleasant musty odour when A/C starts',
            'Weak cooling performance on long drives'
        ],
        afterTitle: 'New Evaporator Installed & Fresh Cabin Airflow',
        afterDesc:
            'Dashboard housing cleaned, new evaporator and seals fitted, system vacuumed and recharged after holding steady leak-test pressure.',
        afterItems: [
            'Sealed cooling unit with verified pressure hold',
            'Clean, odour-free cabin airflow',
            'Dashboard refitted neatly without rattles'
        ]
    },
    compressor: {
        beforeTitle: 'Noisy Compressor Clutch & Low Compression',
        beforeDesc:
            'Worn bearing noise and poor compressor pumping failed to circulate refrigerant effectively, leaving vents lukewarm at idle.',
        beforeItems: [
            'Audible bearing or clutch engagement noise',
            'Weak pressure differential on manifold gauges',
            'Intermittent cooling drop-outs'
        ],
        afterTitle: 'Serviced Compressor Assembly & Optimal Pressures',
        afterDesc:
            'Compressor serviced with balanced oil levels, lines checked, and full refrigerant charge verified for quiet operation and steady cooling.',
        afterItems: [
            'Smooth, quiet clutch engagement',
            'Healthy suction and discharge pressures',
            'Consistent vent temperature under load'
        ]
    }
};

const baTabs = document.querySelectorAll('.ba-tab');
const baBeforeTitle = document.getElementById('baBeforeTitle');
const baBeforeDesc = document.getElementById('baBeforeDesc');
const baBeforeList = document.getElementById('baBeforeList');
const baAfterTitle = document.getElementById('baAfterTitle');
const baAfterDesc = document.getElementById('baAfterDesc');
const baAfterList = document.getElementById('baAfterList');

function renderBeforeAfterCase(key) {
    const data = beforeAfterCases[key];
    if (!data || !baBeforeTitle) return;

    baBeforeTitle.textContent = data.beforeTitle;
    baBeforeDesc.textContent = data.beforeDesc;
    baBeforeList.innerHTML = data.beforeItems
        .map((item) => `<li><i class="fas fa-xmark" aria-hidden="true"></i> ${item}</li>`)
        .join('');

    baAfterTitle.textContent = data.afterTitle;
    baAfterDesc.textContent = data.afterDesc;
    baAfterList.innerHTML = data.afterItems
        .map((item) => `<li><i class="fas fa-check" aria-hidden="true"></i> ${item}</li>`)
        .join('');
}

baTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
        baTabs.forEach((t) => {
            const active = t === tab;
            t.classList.toggle('active', active);
            t.setAttribute('aria-selected', String(active));
        });
        renderBeforeAfterCase(tab.dataset.baCase);
    });
});

/* ==========================================================================
   WORKSHOP GALLERY FILTERS & LIGHTBOX
   ========================================================================== */
const galleryFilters = document.querySelectorAll('.gallery-filter');
const galleryCards = document.querySelectorAll('#workshopGallery .gallery-card');
const lightbox = document.getElementById('galleryLightbox');

galleryFilters.forEach((btn) => {
    btn.addEventListener('click', () => {
        const filter = btn.dataset.filter;
        galleryFilters.forEach((b) => {
            const active = b === btn;
            b.classList.toggle('active', active);
            b.setAttribute('aria-selected', String(active));
        });

        galleryCards.forEach((card) => {
            const hide = filter !== 'all' && card.dataset.category !== filter;
            card.classList.toggle('is-hidden', hide);
        });
    });
});

let lastFocusedTrigger = null;

function openLightbox(card) {
    if (!lightbox) return;
    lastFocusedTrigger = card;
    const img = lightbox.querySelector('img');
    const title = lightbox.querySelector('h3');
    const desc = lightbox.querySelector('p');

    const cardImg = card.querySelector('img');
    img.src = cardImg?.currentSrc || cardImg?.src || '';
    img.alt = cardImg?.alt || card.dataset.title;
    title.textContent = card.dataset.title;
    desc.textContent = card.dataset.description;

    lightbox.classList.add('open');
    lightbox.setAttribute('aria-hidden', 'false');
    document.body.classList.add('lightbox-open');
    lightbox.querySelector('.lightbox-close')?.focus();
}

function closeLightbox() {
    if (!lightbox || !lightbox.classList.contains('open')) return;
    lightbox.classList.remove('open');
    lightbox.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('lightbox-open');
    lastFocusedTrigger?.focus();
}

galleryCards.forEach((card) => {
    card.addEventListener('click', () => openLightbox(card));
    card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openLightbox(card);
        }
    });
});

if (lightbox) {
    lightbox.querySelector('.lightbox-close')?.addEventListener('click', closeLightbox);
    lightbox.addEventListener('click', (e) => {
        if (e.target === lightbox) closeLightbox();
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
   GLOBAL ESCAPE KEY HANDLER
   ========================================================================== */
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        closeLightbox();
        setMobileMenuState(false);
    }
});

/* ==========================================================================
   SERVICE INQUIRY FORM VALIDATION & SUBMISSION
   ========================================================================== */
const contactForm = document.getElementById('contactForm');
const formErrorBanner = document.getElementById('formErrorBanner');
const formSuccessState = document.getElementById('formSuccessState');
const inquiryPreview = document.getElementById('inquiryPreview');
const reopenWhatsAppBtn = document.getElementById('reopenWhatsAppBtn');
const sendEmailFallbackBtn = document.getElementById('sendEmailFallbackBtn');
const copyInquiryBtn = document.getElementById('copyInquiryBtn');
const resetInquiryBtn = document.getElementById('resetInquiryBtn');

function setFieldError(field, message) {
    if (!field) return;
    field.setAttribute('aria-invalid', 'true');
    const errorEl = document.getElementById(`${field.id}Error`);
    if (errorEl) errorEl.textContent = message;
}

function clearFieldError(field) {
    if (!field) return;
    field.removeAttribute('aria-invalid');
    const errorEl = document.getElementById(`${field.id}Error`);
    if (errorEl) errorEl.textContent = '';
}

function validatePhone(value) {
    const cleaned = value.replace(/[\s\-().]/g, '');
    return /^\+?\d{9,15}$/.test(cleaned);
}

if (contactForm) {
    const fields = contactForm.querySelectorAll('input, select, textarea');
    fields.forEach((field) => {
        field.addEventListener('input', () => {
            clearFieldError(field);
            if (formErrorBanner) formErrorBanner.hidden = true;
        });
        field.addEventListener('change', () => {
            clearFieldError(field);
            if (formErrorBanner) formErrorBanner.hidden = true;
        });
    });

    contactForm.addEventListener('submit', (e) => {
        e.preventDefault();

        const nameEl = document.getElementById('customerName');
        const phoneEl = document.getElementById('customerPhone');
        const makeEl = document.getElementById('vehicleMake');
        const modelEl = document.getElementById('vehicleModel');
        const yearEl = document.getElementById('vehicleYear');
        const serviceEl = document.getElementById('serviceType');
        const issueEl = document.getElementById('acIssue');

        const errors = [];
        fields.forEach(clearFieldError);

        if (!nameEl.value.trim() || nameEl.value.trim().length < 2) {
            setFieldError(nameEl, 'Please enter your name.');
            errors.push(nameEl);
        }

        if (!validatePhone(phoneEl.value.trim())) {
            setFieldError(phoneEl, 'Enter a valid phone number (e.g. 077 123 4567).');
            errors.push(phoneEl);
        }

        if (!makeEl.value.trim()) {
            setFieldError(makeEl, 'Please enter your vehicle make (e.g. Toyota).');
            errors.push(makeEl);
        }

        if (!modelEl.value.trim()) {
            setFieldError(modelEl, 'Please enter your vehicle model (e.g. Aqua).');
            errors.push(modelEl);
        }

        const yearVal = yearEl.value.trim();
        if (yearVal) {
            const yearNum = Number(yearVal);
            if (!Number.isInteger(yearNum) || yearNum < 1975 || yearNum > 2027) {
                setFieldError(yearEl, 'Enter a year between 1975 and 2027.');
                errors.push(yearEl);
            }
        }

        if (!serviceEl.value) {
            setFieldError(serviceEl, 'Please select a service.');
            errors.push(serviceEl);
        }

        if (!issueEl.value.trim() || issueEl.value.trim().length < 6) {
            setFieldError(issueEl, 'Briefly describe the A/C issue (at least 6 characters).');
            errors.push(issueEl);
        }

        if (errors.length > 0) {
            if (formErrorBanner) {
                formErrorBanner.textContent = `Please check the ${errors.length} highlighted field${errors.length > 1 ? 's' : ''} below before sending.`;
                formErrorBanner.hidden = false;
            }
            errors[0].focus();
            return;
        }

        const vehicleLine = [yearVal, makeEl.value.trim(), modelEl.value.trim()].filter(Boolean).join(' ');
        const formattedMessage = [
            'Hello New Auto Air Condition,',
            '',
            '*Vehicle A/C Service Inquiry*',
            `Name: ${nameEl.value.trim()}`,
            `Phone: ${phoneEl.value.trim()}`,
            `Vehicle: ${vehicleLine}`,
            `Service Required: ${serviceEl.value}`,
            `Issue: ${issueEl.value.trim()}`
        ].join('\n');

        const whatsappURL = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(formattedMessage)}`;
        const emailSubject = `Vehicle A/C Inquiry - ${vehicleLine}`;
        const mailtoURL = `mailto:${WORKSHOP_EMAIL}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(formattedMessage)}`;

        window.open(whatsappURL, '_blank', 'noopener,noreferrer');

        if (inquiryPreview) inquiryPreview.textContent = formattedMessage;
        if (reopenWhatsAppBtn) reopenWhatsAppBtn.href = whatsappURL;
        if (sendEmailFallbackBtn) sendEmailFallbackBtn.href = mailtoURL;

        contactForm.hidden = true;
        if (formSuccessState) formSuccessState.hidden = false;
    });
}

if (copyInquiryBtn && inquiryPreview) {
    copyInquiryBtn.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(inquiryPreview.textContent);
            copyInquiryBtn.innerHTML = '<i class="fas fa-check" aria-hidden="true"></i> Copied';
            setTimeout(() => {
                copyInquiryBtn.innerHTML = '<i class="fas fa-copy" aria-hidden="true"></i> Copy Details';
            }, 2200);
        } catch {
            copyInquiryBtn.textContent = 'Copy manually above';
        }
    });
}

if (resetInquiryBtn && contactForm && formSuccessState) {
    resetInquiryBtn.addEventListener('click', () => {
        contactForm.reset();
        contactForm.querySelectorAll('input, select, textarea').forEach(clearFieldError);
        if (formErrorBanner) formErrorBanner.hidden = true;
        formSuccessState.hidden = true;
        contactForm.hidden = false;
    });
}

/* ==========================================================================
   INIT
   ========================================================================== */
const yearEl = document.getElementById('currentYear');
if (yearEl) yearEl.textContent = String(new Date().getFullYear());

updateWorkshopStatus();
setInterval(updateWorkshopStatus, 60000);
onScrollUpdate();
