import { getSupabaseClient, isSupabaseConfigured } from './supabase-client.js';

const GA4_ID = (import.meta.env.VITE_GA4_MEASUREMENT_ID || '').trim();
const VISITOR_KEY = 'naac_anon_vid';
const SESSION_KEY = 'naac_anon_sid';

function generateAnonId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function getVisitorIdentity() {
  let visitorId = '';
  let isNewVisitor = true;
  let sessionId = '';

  try {
    const existing = localStorage.getItem(VISITOR_KEY);
    if (existing) {
      visitorId = existing;
      isNewVisitor = false;
    } else {
      visitorId = generateAnonId();
      localStorage.setItem(VISITOR_KEY, visitorId);
    }

    const existingSession = sessionStorage.getItem(SESSION_KEY);
    if (existingSession) {
      sessionId = existingSession;
    } else {
      sessionId = generateAnonId();
      sessionStorage.setItem(SESSION_KEY, sessionId);
    }
  } catch {
    visitorId = generateAnonId();
    sessionId = generateAnonId();
  }

  return { visitorId, sessionId, isNewVisitor };
}

function detectDeviceType() {
  const w = window.innerWidth || document.documentElement.clientWidth || 1024;
  if (w < 768) return 'Mobile';
  if (w < 1024) return 'Tablet';
  return 'Desktop';
}

function normalizeReferrerSource() {
  const ref = (document.referrer || '').trim();
  if (!ref) return 'Direct';
  try {
    const host = new URL(ref).hostname.toLowerCase();
    if (host.includes(window.location.hostname.toLowerCase())) return 'Direct';
    if (host.includes('google.')) return 'Google';
    if (host.includes('facebook.') || host.includes('fb.com') || host.includes('l.instagram.')) return 'Facebook';
    if (host.includes('bing.')) return 'Bing';
    if (host.includes('yahoo.')) return 'Yahoo';
    return host.replace(/^www\./, '');
  } catch {
    return 'Direct';
  }
}

function initGa4Script() {
  if (!GA4_ID || !/^G-[A-Z0-9]+$/i.test(GA4_ID)) return;
  if (window.gtag) return;

  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    window.dataLayer.push(arguments);
  };
  window.gtag('js', new Date());
  window.gtag('config', GA4_ID, { anonymize_ip: true });

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA4_ID)}`;
  document.head.appendChild(script);
}

async function trackEvent(eventType, extra = {}) {
  try {
    if (typeof window.gtag === 'function') {
      window.gtag('event', eventType, {
        page_path: window.location.pathname,
        service_name: extra.serviceName || undefined,
      });
    }

    if (!isSupabaseConfigured()) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const { visitorId, sessionId, isNewVisitor } = getVisitorIdentity();
    await supabase.from('analytics_events').insert({
      event_type: eventType,
      page_path: window.location.pathname || '/',
      page_title: (document.title || '').slice(0, 180),
      referrer_source: normalizeReferrerSource(),
      device_type: detectDeviceType(),
      visitor_id: visitorId,
      session_id: sessionId,
      is_new_visitor: isNewVisitor,
      service_name: String(extra.serviceName || '').slice(0, 120),
    });
  } catch {
    // Analytics must never interrupt public site behavior
  }
}

export function initPublicAnalytics() {
  if (window.location.pathname.startsWith('/admin')) return;

  initGa4Script();
  trackEvent('page_view');

  document.addEventListener(
    'click',
    (event) => {
      const link = event.target.closest('a');
      if (!link) return;
      const href = link.getAttribute('href') || '';

      if (href.startsWith('tel:')) {
        trackEvent('phone_click');
      } else if (href.includes('wa.me/') || href.includes('api.whatsapp.com')) {
        trackEvent('whatsapp_click');
      } else if (href.includes('google.com/maps/dir') || href.includes('google.com/maps/place')) {
        trackEvent('directions_click');
      }
    },
    { passive: true }
  );

  document.addEventListener('naac:booking-submitted', (event) => {
    trackEvent('booking_submit', { serviceName: event.detail?.service || '' });
  });
}
