import {
  Chart,
  LineController,
  LineElement,
  PointElement,
  BarController,
  BarElement,
  DoughnutController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { getSupabaseClient } from './supabase-client.js';

Chart.register(
  LineController,
  LineElement,
  PointElement,
  BarController,
  BarElement,
  DoughnutController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  Filler
);

const COLOMBO_TZ = 'Asia/Colombo';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatNumber(n) {
  return Number(n || 0).toLocaleString('en-US');
}

function formatCurrencyLkr(n) {
  return `LKR ${Math.round(Number(n || 0)).toLocaleString('en-US')}`;
}

function getColomboTodayIso() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: COLOMBO_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function shiftIsoDate(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function computePresetRange(preset) {
  const today = getColomboTodayIso();
  const [y, m] = today.split('-').map(Number);

  switch (preset) {
    case 'today':
      return { startDate: today, endDate: today };
    case 'yesterday': {
      const yest = shiftIsoDate(today, -1);
      return { startDate: yest, endDate: yest };
    }
    case '7d':
      return { startDate: shiftIsoDate(today, -6), endDate: today };
    case '30d':
      return { startDate: shiftIsoDate(today, -29), endDate: today };
    case 'this_month':
      return { startDate: `${y}-${String(m).padStart(2, '0')}-01`, endDate: today };
    case 'last_month': {
      const firstThisMonth = new Date(Date.UTC(y, m - 1, 1));
      const lastPrevMonth = new Date(firstThisMonth.getTime() - 86400000);
      const firstPrevMonth = new Date(Date.UTC(lastPrevMonth.getUTCFullYear(), lastPrevMonth.getUTCMonth(), 1));
      return {
        startDate: firstPrevMonth.toISOString().slice(0, 10),
        endDate: lastPrevMonth.toISOString().slice(0, 10),
      };
    }
    case 'this_year':
      return { startDate: `${y}-01-01`, endDate: today };
    default:
      return { startDate: shiftIsoDate(today, -29), endDate: today };
  }
}

function toColomboDateKey(isoTimestamp) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: COLOMBO_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(isoTimestamp));
    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return `${map.year}-${map.month}-${map.day}`;
  } catch {
    return String(isoTimestamp || '').slice(0, 10);
  }
}

function bucketKey(isoDate, granularity) {
  if (granularity === 'yearly') return isoDate.slice(0, 4);
  if (granularity === 'monthly') return isoDate.slice(0, 7);
  if (granularity === 'weekly') {
    const d = new Date(`${isoDate}T00:00:00Z`);
    const day = d.getUTCDay();
    const diff = day === 0 ? -6 : 1 - day;
    d.setUTCDate(d.getUTCDate() + diff);
    return `Wk ${d.toISOString().slice(0, 10)}`;
  }
  return isoDate;
}

function enumerateDays(startDate, endDate) {
  const days = [];
  let cur = startDate;
  let guard = 0;
  while (cur <= endDate && guard < 400) {
    days.push(cur);
    cur = shiftIsoDate(cur, 1);
    guard += 1;
  }
  return days;
}

export function initAnalyticsModule({ getSessionUser, getServices, showToast }) {
  const root = document.getElementById('analytics-root');
  if (!root) return null;

  const supabase = getSupabaseClient();
  const initialRange = computePresetRange('30d');

  const aState = {
    preset: '30d',
    startDate: initialRange.startDate,
    endDate: initialRange.endDate,
    activeTab: 'overview',
    granularity: 'daily',
    loading: false,
    loadedOnce: false,
    events: [],
    jobs: [],
    expenses: [],
    apiData: null,
    charts: {},
  };

  function destroyChart(key) {
    if (aState.charts[key]) {
      aState.charts[key].destroy();
      delete aState.charts[key];
    }
  }

  function destroyAllCharts() {
    Object.keys(aState.charts).forEach(destroyChart);
  }

  function renderShell() {
    root.innerHTML = `
      <div class="analytics-toolbar">
        <div class="analytics-date-presets" id="an-presets">
          <button type="button" class="preset-btn" data-preset="today">Today</button>
          <button type="button" class="preset-btn" data-preset="yesterday">Yesterday</button>
          <button type="button" class="preset-btn" data-preset="7d">Last 7 days</button>
          <button type="button" class="preset-btn is-active" data-preset="30d">Last 30 days</button>
          <button type="button" class="preset-btn" data-preset="this_month">This month</button>
          <button type="button" class="preset-btn" data-preset="last_month">Last month</button>
          <button type="button" class="preset-btn" data-preset="this_year">This year</button>
          <button type="button" class="preset-btn" data-preset="custom">Custom range</button>
        </div>

        <div class="analytics-custom-range">
          <input type="date" id="an-start-date" value="${escapeHtml(aState.startDate)}" aria-label="Start date">
          <span>to</span>
          <input type="date" id="an-end-date" value="${escapeHtml(aState.endDate)}" aria-label="End date">
          <button type="button" class="btn btn-secondary btn-sm" id="an-apply-range">Apply</button>
          <button type="button" class="btn btn-primary btn-sm" id="an-refresh-btn">Refresh</button>
        </div>
      </div>

      <div class="analytics-sources-bar">
        <div class="source-badges" id="an-source-badges"></div>
        <div class="analytics-loading-bar" id="an-loading-indicator" hidden>
          <span class="spinner" style="width:16px;height:16px;border-color:#cbd5e1;border-top-color:#08111f;"></span>
          <span>Loading analytics…</span>
        </div>
      </div>

      <div class="analytics-subtabs" id="an-subtabs" role="tablist">
        <button type="button" class="analytics-subtab is-active" data-an-tab="overview">Overview</button>
        <button type="button" class="analytics-subtab" data-an-tab="website">Website Analytics</button>
        <button type="button" class="analytics-subtab" data-an-tab="customer">Customer Analytics</button>
        <button type="button" class="analytics-subtab" data-an-tab="seo">SEO Performance</button>
        <button type="button" class="analytics-subtab" data-an-tab="business">Business Performance</button>
      </div>

      <div id="an-tab-content"></div>

      <!-- Log Completed Job Modal -->
      <div class="modal-backdrop" id="an-job-modal" role="dialog" aria-modal="true" aria-labelledby="an-job-modal-title" hidden>
        <div class="modal-card">
          <div class="modal-header">
            <h3 id="an-job-modal-title">Log Completed Job</h3>
            <button type="button" class="modal-close" data-close-an-modal="an-job-modal" aria-label="Close">&times;</button>
          </div>
          <form class="admin-form modal-body" id="an-job-form">
            <div class="form-grid-2">
              <div class="field">
                <label for="an-job-date">Completion Date *</label>
                <input id="an-job-date" type="date" required>
              </div>
              <div class="field">
                <label for="an-job-amount">Bill Amount (LKR) *</label>
                <input id="an-job-amount" type="number" min="0" step="50" required placeholder="e.g. 12500">
              </div>
            </div>
            <div class="field">
              <label for="an-job-service">Service Performed *</label>
              <select id="an-job-service" required></select>
            </div>
            <div class="field">
              <label for="an-job-vehicle">Vehicle Model (non-PII, optional)</label>
              <input id="an-job-vehicle" type="text" placeholder="e.g. Toyota Aqua">
            </div>
            <div class="field">
              <label for="an-job-notes">Notes (optional)</label>
              <input id="an-job-notes" type="text" placeholder="e.g. R134a refill & O-ring seal">
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-close-an-modal="an-job-modal">Cancel</button>
              <button type="submit" class="btn btn-primary" id="an-save-job-btn">Save Job Record</button>
            </div>
          </form>
        </div>
      </div>

      <!-- Log Workshop Expense Modal -->
      <div class="modal-backdrop" id="an-expense-modal" role="dialog" aria-modal="true" aria-labelledby="an-exp-modal-title" hidden>
        <div class="modal-card">
          <div class="modal-header">
            <h3 id="an-exp-modal-title">Log Workshop Expense</h3>
            <button type="button" class="modal-close" data-close-an-modal="an-expense-modal" aria-label="Close">&times;</button>
          </div>
          <form class="admin-form modal-body" id="an-expense-form">
            <div class="form-grid-2">
              <div class="field">
                <label for="an-exp-date">Expense Date *</label>
                <input id="an-exp-date" type="date" required>
              </div>
              <div class="field">
                <label for="an-exp-amount">Amount (LKR) *</label>
                <input id="an-exp-amount" type="number" min="0" step="50" required placeholder="e.g. 24000">
              </div>
            </div>
            <div class="field">
              <label for="an-exp-category">Category *</label>
              <select id="an-exp-category" required>
                <option value="Parts & Refrigerant">Parts &amp; Refrigerant</option>
                <option value="Workshop Supplies">Workshop Supplies</option>
                <option value="Utilities & Rent">Utilities &amp; Rent</option>
                <option value="Staff & Labor">Staff &amp; Labor</option>
                <option value="Equipment & Tools">Equipment &amp; Tools</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div class="field">
              <label for="an-exp-desc">Description *</label>
              <input id="an-exp-desc" type="text" required placeholder="e.g. R134a refrigerant cylinder">
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-close-an-modal="an-expense-modal">Cancel</button>
              <button type="submit" class="btn btn-primary" id="an-save-exp-btn">Save Expense</button>
            </div>
          </form>
        </div>
      </div>
    `;

    bindEvents();
  }

  function bindEvents() {
    root.querySelector('#an-presets')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-preset]');
      if (!btn) return;
      const preset = btn.dataset.preset;
      aState.preset = preset;
      root.querySelectorAll('#an-presets .preset-btn').forEach((b) => b.classList.toggle('is-active', b === btn));

      if (preset !== 'custom') {
        const range = computePresetRange(preset);
        aState.startDate = range.startDate;
        aState.endDate = range.endDate;
        root.querySelector('#an-start-date').value = range.startDate;
        root.querySelector('#an-end-date').value = range.endDate;
        fetchAnalyticsData();
      }
    });

    root.querySelector('#an-apply-range')?.addEventListener('click', () => {
      const s = root.querySelector('#an-start-date').value;
      const e = root.querySelector('#an-end-date').value;
      if (!s || !e || s > e) {
        showToast('Please select a valid start and end date.', 'error');
        return;
      }
      aState.preset = 'custom';
      aState.startDate = s;
      aState.endDate = e;
      root.querySelectorAll('#an-presets .preset-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.preset === 'custom'));
      fetchAnalyticsData();
    });

    root.querySelector('#an-refresh-btn')?.addEventListener('click', () => fetchAnalyticsData());

    root.querySelector('#an-subtabs')?.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-an-tab]');
      if (!tab) return;
      aState.activeTab = tab.dataset.anTab;
      root.querySelectorAll('#an-subtabs .analytics-subtab').forEach((t) => t.classList.toggle('is-active', t === tab));
      renderActiveTab();
    });

    root.addEventListener('click', (e) => {
      const closeBtn = e.target.closest('[data-close-an-modal]');
      if (closeBtn) {
        const m = root.querySelector(`#${closeBtn.dataset.closeAnModal}`);
        if (m) m.hidden = true;
      }
    });

    root.querySelector('#an-job-form')?.addEventListener('submit', handleSaveJob);
    root.querySelector('#an-expense-form')?.addEventListener('submit', handleSaveExpense);
  }

  async function fetchAnalyticsData() {
    if (!supabase) return;
    aState.loading = true;
    const loader = root.querySelector('#an-loading-indicator');
    if (loader) loader.hidden = false;

    const startIso = `${aState.startDate}T00:00:00+05:30`;
    const endIso = `${aState.endDate}T23:59:59+05:30`;

    try {
      const { data: { session } } = await supabase.auth.getSession();

      const [eventsRes, jobsRes, expensesRes, apiRes] = await Promise.all([
        supabase
          .from('analytics_events')
          .select('event_type, page_path, page_title, referrer_source, device_type, visitor_id, session_id, is_new_visitor, service_name, created_at')
          .gte('created_at', new Date(startIso).toISOString())
          .lte('created_at', new Date(endIso).toISOString())
          .order('created_at', { ascending: true })
          .limit(10000),
        supabase
          .from('analytics_jobs')
          .select('*')
          .gte('job_date', aState.startDate)
          .lte('job_date', aState.endDate)
          .order('job_date', { ascending: false }),
        supabase
          .from('analytics_expenses')
          .select('*')
          .gte('expense_date', aState.startDate)
          .lte('expense_date', aState.endDate)
          .order('expense_date', { ascending: false }),
        session?.access_token
          ? fetch(`/api/analytics?startDate=${encodeURIComponent(aState.startDate)}&endDate=${encodeURIComponent(aState.endDate)}`, {
              headers: { Authorization: `Bearer ${session.access_token}` },
            })
              .then(async (r) => (r.ok ? r.json() : null))
              .catch(() => null)
          : Promise.resolve(null),
      ]);

      if (eventsRes.error) throw new Error(eventsRes.error.message);
      if (jobsRes.error) throw new Error(jobsRes.error.message);
      if (expensesRes.error) throw new Error(expensesRes.error.message);

      aState.events = eventsRes.data || [];
      aState.jobs = jobsRes.data || [];
      aState.expenses = expensesRes.data || [];
      aState.apiData = apiRes;
      aState.loadedOnce = true;

      renderSourceBadges();
      renderActiveTab();
    } catch (err) {
      console.error(err);
      showToast(`Analytics error: ${err.message}`, 'error');
      const content = root.querySelector('#an-tab-content');
      if (content) {
        content.innerHTML = `
          <div class="analytics-notice">
            <strong>Unable to load analytics tables.</strong>
            <p>${escapeHtml(err.message)}. Ensure <code>supabase/migrations/004_analytics_schema.sql</code> has been executed in Supabase SQL Editor.</p>
          </div>`;
      }
    } finally {
      aState.loading = false;
      if (loader) loader.hidden = true;
    }
  }

  function renderSourceBadges() {
    const box = root.querySelector('#an-source-badges');
    if (!box) return;
    const ga4Ok = Boolean(aState.apiData?.ga4?.configured && !aState.apiData?.ga4?.error);
    const gscOk = Boolean(aState.apiData?.gsc?.configured && !aState.apiData?.gsc?.error);
    box.innerHTML = `
      <span class="source-pill is-connected"><span class="dot"></span>Supabase Events: Active (${formatNumber(aState.events.length)} events)</span>
      <span class="source-pill ${ga4Ok ? 'is-connected' : 'is-warn'}"><span class="dot"></span>GA4 Data API: ${ga4Ok ? 'Connected' : 'Using Supabase fallback'}</span>
      <span class="source-pill ${gscOk ? 'is-connected' : 'is-warn'}"><span class="dot"></span>Search Console: ${gscOk ? 'Connected' : 'Not connected'}</span>
    `;
  }

  // Aggregate Supabase events as reliable primary/fallback metrics
  function computeSupabaseMetrics() {
    const pageViewsList = aState.events.filter((e) => e.event_type === 'page_view');
    const uniqueVisitorsSet = new Set();
    const sessionsSet = new Set();
    const newVisitorsSet = new Set();
    const returningVisitorsSet = new Set();

    const pageMap = new Map();
    const sourceMap = new Map();
    const deviceMap = new Map();
    const dailyMap = new Map();

    for (const d of enumerateDays(aState.startDate, aState.endDate)) {
      dailyMap.set(d, {
        date: d,
        sessions: new Set(),
        visitors: new Set(),
        pageViews: 0,
        phone: 0,
        whatsapp: 0,
        directions: 0,
        booking: 0,
      });
    }

    for (const ev of pageViewsList) {
      uniqueVisitorsSet.add(ev.visitor_id);
      sessionsSet.add(ev.session_id);
      if (ev.is_new_visitor) newVisitorsSet.add(ev.visitor_id);
      else returningVisitorsSet.add(ev.visitor_id);

      const pKey = ev.page_path || '/';
      if (!pageMap.has(pKey)) pageMap.set(pKey, { path: pKey, pageViews: 0, visitors: new Set() });
      const pEntry = pageMap.get(pKey);
      pEntry.pageViews += 1;
      pEntry.visitors.add(ev.visitor_id);

      const sKey = ev.referrer_source || 'Direct';
      if (!sourceMap.has(sKey)) sourceMap.set(sKey, { source: sKey, sessions: new Set(), visitors: new Set() });
      sourceMap.get(sKey).sessions.add(ev.session_id);
      sourceMap.get(sKey).visitors.add(ev.visitor_id);

      const devKey = ev.device_type || 'Desktop';
      if (!deviceMap.has(devKey)) deviceMap.set(devKey, { device: devKey, visitors: new Set(), sessions: new Set() });
      deviceMap.get(devKey).visitors.add(ev.visitor_id);
      deviceMap.get(devKey).sessions.add(ev.session_id);

      const dayKey = toColomboDateKey(ev.created_at);
      if (dailyMap.has(dayKey)) {
        const dEntry = dailyMap.get(dayKey);
        dEntry.pageViews += 1;
        dEntry.sessions.add(ev.session_id);
        dEntry.visitors.add(ev.visitor_id);
      }
    }

    let phoneClicks = 0;
    let whatsappClicks = 0;
    let directionsClicks = 0;
    let bookingSubmits = 0;
    const serviceInquiryMap = new Map();

    for (const ev of aState.events) {
      const dayKey = toColomboDateKey(ev.created_at);
      const dEntry = dailyMap.get(dayKey);

      if (ev.event_type === 'phone_click') {
        phoneClicks += 1;
        if (dEntry) dEntry.phone += 1;
      } else if (ev.event_type === 'whatsapp_click') {
        whatsappClicks += 1;
        if (dEntry) dEntry.whatsapp += 1;
      } else if (ev.event_type === 'directions_click') {
        directionsClicks += 1;
        if (dEntry) dEntry.directions += 1;
      } else if (ev.event_type === 'booking_submit') {
        bookingSubmits += 1;
        if (dEntry) dEntry.booking += 1;
        const svc = ev.service_name || 'General Inquiry';
        serviceInquiryMap.set(svc, (serviceInquiryMap.get(svc) || 0) + 1);
      }
    }

    const daily = Array.from(dailyMap.values()).map((d) => ({
      date: d.date,
      sessions: d.sessions.size,
      users: d.visitors.size,
      pageViews: d.pageViews,
      phone: d.phone,
      whatsapp: d.whatsapp,
      directions: d.directions,
      booking: d.booking,
    }));

    return {
      summary: {
        totalVisitors: sessionsSet.size,
        uniqueVisitors: uniqueVisitorsSet.size,
        pageViews: pageViewsList.length,
        newVisitors: newVisitorsSet.size,
        returningVisitors: returningVisitorsSet.size,
      },
      inquiries: {
        phoneClicks,
        whatsappClicks,
        directionsClicks,
        bookingSubmits,
        totalInquiries: phoneClicks + whatsappClicks + directionsClicks + bookingSubmits,
      },
      daily,
      topPages: Array.from(pageMap.values())
        .map((p) => ({ path: p.path, pageViews: p.pageViews, users: p.visitors.size }))
        .sort((a, b) => b.pageViews - a.pageViews)
        .slice(0, 12),
      sources: Array.from(sourceMap.values())
        .map((s) => ({ source: s.source, channel: s.source, sessions: s.sessions.size, users: s.visitors.size }))
        .sort((a, b) => b.sessions - a.sessions)
        .slice(0, 12),
      devices: Array.from(deviceMap.values())
        .map((d) => ({ device: d.device, users: d.visitors.size, sessions: d.sessions.size }))
        .sort((a, b) => b.users - a.users),
      serviceInquiries: Array.from(serviceInquiryMap.entries())
        .map(([service, count]) => ({ service, count }))
        .sort((a, b) => b.count - a.count),
    };
  }

  function getMergedMetrics() {
    const sb = computeSupabaseMetrics();
    const ga4 = aState.apiData?.ga4;
    const useGa4 = Boolean(ga4?.configured && !ga4?.error);

    const summary = useGa4 ? ga4.summary : sb.summary;
    const ga4Events = ga4?.events || {};
    const inquiries = {
      phoneClicks: Math.max(sb.inquiries.phoneClicks, ga4Events.phone_click || 0),
      whatsappClicks: Math.max(sb.inquiries.whatsappClicks, ga4Events.whatsapp_click || 0),
      directionsClicks: Math.max(sb.inquiries.directionsClicks, ga4Events.directions_click || 0),
      bookingSubmits: Math.max(sb.inquiries.bookingSubmits, ga4Events.booking_submit || 0),
    };
    inquiries.totalInquiries =
      inquiries.phoneClicks + inquiries.whatsappClicks + inquiries.directionsClicks + inquiries.bookingSubmits;

    return {
      sourceLabel: useGa4 ? 'Google Analytics 4' : 'Supabase Site Tracker',
      summary,
      inquiries,
      dailyTraffic: useGa4 && ga4.daily?.length ? ga4.daily : sb.daily,
      dailyInquiries: sb.daily,
      topPages: useGa4 && ga4.topPages?.length ? ga4.topPages : sb.topPages,
      sources: useGa4 && ga4.sources?.length ? ga4.sources : sb.sources,
      devices: useGa4 && ga4.devices?.length ? ga4.devices : sb.devices,
      serviceInquiries: sb.serviceInquiries,
    };
  }

  function renderActiveTab() {
    destroyAllCharts();
    const container = root.querySelector('#an-tab-content');
    if (!container) return;

    if (aState.activeTab === 'overview') renderOverviewTab(container);
    else if (aState.activeTab === 'website') renderWebsiteTab(container);
    else if (aState.activeTab === 'customer') renderCustomerTab(container);
    else if (aState.activeTab === 'seo') renderSeoTab(container);
    else if (aState.activeTab === 'business') renderBusinessTab(container);
  }

  // --------------------------------------------------------------------------
  // A. OVERVIEW TAB
  // --------------------------------------------------------------------------
  function renderOverviewTab(container) {
    const m = getMergedMetrics();
    const { summary: s, inquiries: inq } = m;

    container.innerHTML = `
      <div class="kpi-grid-4">
        <article class="kpi-card"><div class="kpi-label">Total Website Visitors</div><div class="kpi-value">${formatNumber(s.totalVisitors)}</div><div class="kpi-sub">Sessions (${escapeHtml(m.sourceLabel)})</div></article>
        <article class="kpi-card"><div class="kpi-label">Unique Visitors</div><div class="kpi-value">${formatNumber(s.uniqueVisitors)}</div><div class="kpi-sub">Distinct browsers/users</div></article>
        <article class="kpi-card"><div class="kpi-label">Page Views</div><div class="kpi-value">${formatNumber(s.pageViews)}</div><div class="kpi-sub">Across all pages</div></article>
        <article class="kpi-card"><div class="kpi-label">New vs Returning</div><div class="kpi-value">${formatNumber(s.newVisitors)} / ${formatNumber(s.returningVisitors)}</div><div class="kpi-sub">New vs returning visitors</div></article>
        <article class="kpi-card"><div class="kpi-label">Total Inquiries</div><div class="kpi-value">${formatNumber(inq.totalInquiries)}</div><div class="kpi-sub">Calls, WhatsApp, Maps &amp; Forms</div></article>
        <article class="kpi-card"><div class="kpi-label">Phone Call Clicks</div><div class="kpi-value">${formatNumber(inq.phoneClicks)}</div><div class="kpi-sub">Click-to-call actions</div></article>
        <article class="kpi-card"><div class="kpi-label">WhatsApp Clicks</div><div class="kpi-value">${formatNumber(inq.whatsappClicks)}</div><div class="kpi-sub">Direct &amp; booking WhatsApp</div></article>
        <article class="kpi-card"><div class="kpi-label">Maps Direction Clicks</div><div class="kpi-value">${formatNumber(inq.directionsClicks)}</div><div class="kpi-sub">Workshop route lookups</div></article>
      </div>

      <div class="analytics-grid-2">
        <div class="card">
          <div class="card-header">
            <div><h2>Visitor &amp; Page View Trend</h2><p>${escapeHtml(aState.startDate)} to ${escapeHtml(aState.endDate)}</p></div>
          </div>
          <div class="chart-box"><canvas id="an-ov-trend-chart"></canvas></div>
        </div>
        <div class="card">
          <div class="card-header">
            <div><h2>Inquiry Channels</h2><p>Customer actions by channel</p></div>
          </div>
          <div class="chart-box"><canvas id="an-ov-inq-chart"></canvas></div>
        </div>
      </div>
    `;

    const trendCtx = root.querySelector('#an-ov-trend-chart')?.getContext('2d');
    if (trendCtx) {
      aState.charts.ovTrend = new Chart(trendCtx, {
        type: 'line',
        data: {
          labels: m.dailyTraffic.map((d) => d.date),
          datasets: [
            {
              label: 'Visitors',
              data: m.dailyTraffic.map((d) => d.sessions),
              borderColor: '#08111f',
              backgroundColor: 'rgba(8, 17, 31, 0.08)',
              fill: true,
              tension: 0.25,
              pointRadius: 2,
            },
            {
              label: 'Page Views',
              data: m.dailyTraffic.map((d) => d.pageViews),
              borderColor: '#64748b',
              backgroundColor: 'transparent',
              borderDash: [4, 4],
              tension: 0.25,
              pointRadius: 2,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'top', align: 'end' } },
          scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
        },
      });
    }

    const inqCtx = root.querySelector('#an-ov-inq-chart')?.getContext('2d');
    if (inqCtx) {
      aState.charts.ovInq = new Chart(inqCtx, {
        type: 'doughnut',
        data: {
          labels: ['Phone Calls', 'WhatsApp', 'Directions', 'Booking Forms'],
          datasets: [
            {
              data: [inq.phoneClicks, inq.whatsappClicks, inq.directionsClicks, inq.bookingSubmits],
              backgroundColor: ['#08111f', '#15803d', '#475569', '#94a3b8'],
              borderWidth: 1,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom' } },
        },
      });
    }
  }

  // --------------------------------------------------------------------------
  // B. WEBSITE ANALYTICS TAB
  // --------------------------------------------------------------------------
  function aggregateTrafficByGranularity(daily, gran) {
    const map = new Map();
    for (const row of daily) {
      const key = bucketKey(row.date, gran);
      if (!map.has(key)) map.set(key, { label: key, sessions: 0, users: 0, pageViews: 0 });
      const b = map.get(key);
      b.sessions += row.sessions;
      b.users += row.users;
      b.pageViews += row.pageViews;
    }
    return Array.from(map.values());
  }

  function renderWebsiteTab(container) {
    const m = getMergedMetrics();
    const series = aggregateTrafficByGranularity(m.dailyTraffic, aState.granularity);

    container.innerHTML = `
      <div class="card">
        <div class="card-header card-header-wrap">
          <div>
            <h2>Visitor Growth (${escapeHtml(m.sourceLabel)})</h2>
            <p>Switch between daily, weekly, monthly, and yearly visitor intervals</p>
          </div>
          <div class="granularity-bar" id="an-granularity">
            <button type="button" class="gran-btn ${aState.granularity === 'daily' ? 'is-active' : ''}" data-gran="daily">Daily</button>
            <button type="button" class="gran-btn ${aState.granularity === 'weekly' ? 'is-active' : ''}" data-gran="weekly">Weekly</button>
            <button type="button" class="gran-btn ${aState.granularity === 'monthly' ? 'is-active' : ''}" data-gran="monthly">Monthly</button>
            <button type="button" class="gran-btn ${aState.granularity === 'yearly' ? 'is-active' : ''}" data-gran="yearly">Yearly</button>
          </div>
        </div>
        <div class="chart-box"><canvas id="an-web-growth-chart"></canvas></div>
      </div>

      <div class="analytics-grid-2">
        <div class="card">
          <div class="card-header"><div><h2>Most Visited Pages</h2><p>Top URLs during selected date range</p></div></div>
          <div class="analytics-table-wrap">
            ${
              m.topPages.length
                ? `<table class="analytics-table">
                    <thead><tr><th>Page Path</th><th class="num">Page Views</th><th class="num">Visitors</th></tr></thead>
                    <tbody>${m.topPages
                      .map(
                        (p) =>
                          `<tr><td><code>${escapeHtml(p.path)}</code></td><td class="num">${formatNumber(p.pageViews)}</td><td class="num">${formatNumber(p.users)}</td></tr>`
                      )
                      .join('')}</tbody>
                  </table>`
                : '<p class="empty-muted">No page view records in this date range.</p>'
            }
          </div>
        </div>

        <div class="card">
          <div class="card-header"><div><h2>Device Breakdown</h2><p>Mobile vs Desktop vs Tablet</p></div></div>
          <div class="chart-box chart-box-sm"><canvas id="an-web-device-chart"></canvas></div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><div><h2>Traffic Sources</h2><p>Where visitors arrived from (Google, Facebook, Direct, etc.)</p></div></div>
        <div class="analytics-table-wrap">
          ${
            m.sources.length
              ? `<table class="analytics-table">
                  <thead><tr><th>Source</th><th>Channel</th><th class="num">Visits</th><th class="num">Visitors</th></tr></thead>
                  <tbody>${m.sources
                    .map(
                      (s) =>
                        `<tr><td><strong>${escapeHtml(s.source)}</strong></td><td>${escapeHtml(s.channel)}</td><td class="num">${formatNumber(s.sessions)}</td><td class="num">${formatNumber(s.users)}</td></tr>`
                    )
                    .join('')}</tbody>
                </table>`
              : '<p class="empty-muted">No traffic source records in this date range.</p>'
          }
        </div>
      </div>
    `;

    root.querySelector('#an-granularity')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-gran]');
      if (!btn) return;
      aState.granularity = btn.dataset.gran;
      renderWebsiteTab(container);
    });

    const growthCtx = root.querySelector('#an-web-growth-chart')?.getContext('2d');
    if (growthCtx) {
      aState.charts.webGrowth = new Chart(growthCtx, {
        type: 'line',
        data: {
          labels: series.map((s) => s.label),
          datasets: [
            {
              label: 'Visitors (Sessions)',
              data: series.map((s) => s.sessions),
              borderColor: '#08111f',
              backgroundColor: 'rgba(8, 17, 31, 0.09)',
              fill: true,
              tension: 0.25,
            },
            {
              label: 'Unique Users',
              data: series.map((s) => s.users),
              borderColor: '#475569',
              backgroundColor: 'transparent',
              tension: 0.25,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
        },
      });
    }

    const devCtx = root.querySelector('#an-web-device-chart')?.getContext('2d');
    if (devCtx && m.devices.length) {
      aState.charts.webDevice = new Chart(devCtx, {
        type: 'doughnut',
        data: {
          labels: m.devices.map((d) => d.device),
          datasets: [
            {
              data: m.devices.map((d) => d.users),
              backgroundColor: ['#08111f', '#64748b', '#cbd5e1'],
            },
          ],
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } },
      });
    }
  }

  // --------------------------------------------------------------------------
  // C. CUSTOMER ANALYTICS TAB
  // --------------------------------------------------------------------------
  function renderCustomerTab(container) {
    const m = getMergedMetrics();
    const { summary: s, inquiries: inq } = m;
    const convRate = s.uniqueVisitors > 0 ? ((inq.totalInquiries / s.uniqueVisitors) * 100).toFixed(1) : '0.0';

    container.innerHTML = `
      <div class="kpi-grid-5">
        <article class="kpi-card"><div class="kpi-label">Phone Number Clicks</div><div class="kpi-value">${formatNumber(inq.phoneClicks)}</div><div class="kpi-sub">Call button taps</div></article>
        <article class="kpi-card"><div class="kpi-label">WhatsApp Clicks</div><div class="kpi-value">${formatNumber(inq.whatsappClicks)}</div><div class="kpi-sub">Direct &amp; chat links</div></article>
        <article class="kpi-card"><div class="kpi-label">Booking Form Submits</div><div class="kpi-value">${formatNumber(inq.bookingSubmits)}</div><div class="kpi-sub">Guided WhatsApp form</div></article>
        <article class="kpi-card"><div class="kpi-label">Directions Clicks</div><div class="kpi-value">${formatNumber(inq.directionsClicks)}</div><div class="kpi-sub">Google Maps directions</div></article>
        <article class="kpi-card"><div class="kpi-label">Inquiry Conversion</div><div class="kpi-value">${convRate}%</div><div class="kpi-sub">Inquiries / Unique visitors</div></article>
      </div>

      <div class="analytics-grid-2">
        <div class="card">
          <div class="card-header"><div><h2>Inquiry Trends</h2><p>Daily customer interactions across channels</p></div></div>
          <div class="chart-box"><canvas id="an-cust-trend-chart"></canvas></div>
        </div>
        <div class="card">
          <div class="card-header"><div><h2>Inquiries by Service</h2><p>From booking form selections</p></div></div>
          ${
            m.serviceInquiries.length
              ? `<table class="analytics-table">
                  <thead><tr><th>Service Selected</th><th class="num">Inquiries</th></tr></thead>
                  <tbody>${m.serviceInquiries
                    .map((row) => `<tr><td>${escapeHtml(row.service)}</td><td class="num">${formatNumber(row.count)}</td></tr>`)
                    .join('')}</tbody>
                </table>`
              : '<p class="empty-muted">No service-specific booking submissions recorded in this period yet.</p>'
          }
        </div>
      </div>
    `;

    const ctx = root.querySelector('#an-cust-trend-chart')?.getContext('2d');
    if (ctx) {
      aState.charts.custTrend = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: m.dailyInquiries.map((d) => d.date),
          datasets: [
            { label: 'Phone Clicks', data: m.dailyInquiries.map((d) => d.phone), backgroundColor: '#08111f' },
            { label: 'WhatsApp', data: m.dailyInquiries.map((d) => d.whatsapp), backgroundColor: '#15803d' },
            { label: 'Directions', data: m.dailyInquiries.map((d) => d.directions), backgroundColor: '#64748b' },
            { label: 'Booking Form', data: m.dailyInquiries.map((d) => d.booking), backgroundColor: '#94a3b8' },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            x: { stacked: true },
            y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } },
          },
        },
      });
    }
  }

  // --------------------------------------------------------------------------
  // D. SEO PERFORMANCE TAB (Google Search Console)
  // --------------------------------------------------------------------------
  function renderSeoTab(container) {
    const gsc = aState.apiData?.gsc;
    if (!gsc || !gsc.configured || gsc.error) {
      const reason = gsc?.error || gsc?.reason || 'Google Search Console API credentials are not configured yet.';
      container.innerHTML = `
        <div class="analytics-notice">
          <strong>Google Search Console Not Connected</strong>
          <p>${escapeHtml(reason)}</p>
          <p>To enable live SEO search clicks, impressions, CTR, average position, top queries, and landing pages, configure <code>GSC_SITE_URL</code> and Google Service Account credentials (<code>GOOGLE_CLIENT_EMAIL</code> &amp; <code>GOOGLE_PRIVATE_KEY</code> or <code>GOOGLE_SERVICE_ACCOUNT_JSON</code>) in Vercel Environment Variables and grant the service account <strong>Restricted</strong> view access in Google Search Console.</p>
        </div>
      `;
      return;
    }

    const s = gsc.summary;
    container.innerHTML = `
      <div class="kpi-grid-4">
        <article class="kpi-card"><div class="kpi-label">Google Search Clicks</div><div class="kpi-value">${formatNumber(s.clicks)}</div><div class="kpi-sub">Organic clicks</div></article>
        <article class="kpi-card"><div class="kpi-label">Search Impressions</div><div class="kpi-value">${formatNumber(s.impressions)}</div><div class="kpi-sub">Search appearances</div></article>
        <article class="kpi-card"><div class="kpi-label">Average CTR</div><div class="kpi-value">${(s.ctr * 100).toFixed(2)}%</div><div class="kpi-sub">Click-through rate</div></article>
        <article class="kpi-card"><div class="kpi-label">Average Position</div><div class="kpi-value">${s.position ? s.position.toFixed(1) : '—'}</div><div class="kpi-sub">Lower is higher rank</div></article>
      </div>

      <div class="card">
        <div class="card-header"><div><h2>Search Clicks &amp; Impressions</h2><p>Google Search Console daily performance</p></div></div>
        <div class="chart-box"><canvas id="an-gsc-chart"></canvas></div>
      </div>

      <div class="analytics-grid-equal">
        <div class="card">
          <div class="card-header"><div><h2>Top Performing Queries</h2><p>Keywords bringing drivers to newautoac.lk</p></div></div>
          <div class="analytics-table-wrap">
            ${
              gsc.topQueries.length
                ? `<table class="analytics-table">
                    <thead><tr><th>Search Query</th><th class="num">Clicks</th><th class="num">Impr.</th><th class="num">CTR</th><th class="num">Pos.</th></tr></thead>
                    <tbody>${gsc.topQueries
                      .map(
                        (q) =>
                          `<tr><td><strong>${escapeHtml(q.query)}</strong></td><td class="num">${formatNumber(q.clicks)}</td><td class="num">${formatNumber(q.impressions)}</td><td class="num">${(q.ctr * 100).toFixed(1)}%</td><td class="num">${q.position.toFixed(1)}</td></tr>`
                      )
                      .join('')}</tbody>
                  </table>`
                : '<p class="empty-muted">No search query data in this range.</p>'
            }
          </div>
        </div>

        <div class="card">
          <div class="card-header"><div><h2>Top Landing Pages</h2><p>Best performing organic entry pages</p></div></div>
          <div class="analytics-table-wrap">
            ${
              gsc.topPages.length
                ? `<table class="analytics-table">
                    <thead><tr><th>Page URL</th><th class="num">Clicks</th><th class="num">Impr.</th><th class="num">Pos.</th></tr></thead>
                    <tbody>${gsc.topPages
                      .map(
                        (p) =>
                          `<tr><td><code>${escapeHtml(p.page.replace(/^https?:\/\/[^/]+/, '') || '/')}</code></td><td class="num">${formatNumber(p.clicks)}</td><td class="num">${formatNumber(p.impressions)}</td><td class="num">${p.position.toFixed(1)}</td></tr>`
                      )
                      .join('')}</tbody>
                  </table>`
                : '<p class="empty-muted">No landing page data in this range.</p>'
            }
          </div>
        </div>
      </div>
    `;

    const ctx = root.querySelector('#an-gsc-chart')?.getContext('2d');
    if (ctx && gsc.daily.length) {
      aState.charts.gscTrend = new Chart(ctx, {
        type: 'line',
        data: {
          labels: gsc.daily.map((d) => d.date),
          datasets: [
            { label: 'Clicks', data: gsc.daily.map((d) => d.clicks), borderColor: '#08111f', tension: 0.25, yAxisID: 'y' },
            { label: 'Impressions', data: gsc.daily.map((d) => d.impressions), borderColor: '#94a3b8', borderDash: [4, 4], tension: 0.25, yAxisID: 'y1' },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            y: { type: 'linear', position: 'left', beginAtZero: true },
            y1: { type: 'linear', position: 'right', beginAtZero: true, grid: { drawOnChartArea: false } },
          },
        },
      });
    }
  }

  // --------------------------------------------------------------------------
  // E. BUSINESS PERFORMANCE TAB (Real Records Only - Never Fake Data)
  // --------------------------------------------------------------------------
  function renderBusinessTab(container) {
    const jobs = aState.jobs;
    const expenses = aState.expenses;
    const hasRecords = jobs.length > 0 || expenses.length > 0;

    const headerActions = `
      <div class="header-btn-group">
        <button type="button" class="btn btn-primary btn-sm" id="an-open-job-modal">+ Log Completed Job</button>
        <button type="button" class="btn btn-secondary btn-sm" id="an-open-exp-modal">+ Log Expense</button>
      </div>
    `;

    if (!hasRecords) {
      container.innerHTML = `
        <div class="card">
          <div class="card-header">
            <div><h2>Business Performance</h2><p>Real workshop revenue, expenses, and completed jobs</p></div>
            ${headerActions}
          </div>
          <div class="analytics-empty">
            <h3>No business records for ${escapeHtml(aState.startDate)} to ${escapeHtml(aState.endDate)}</h3>
            <p>Only actual logged workshop jobs and expenses are displayed here. Click <strong>+ Log Completed Job</strong> or <strong>+ Log Expense</strong> to record real figures.</p>
          </div>
        </div>
      `;
      bindBusinessModalTriggers(container);
      return;
    }

    const totalRevenue = jobs.reduce((sum, j) => sum + Number(j.bill_amount_lkr || 0), 0);
    const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.amount_lkr || 0), 0);
    const netProfit = totalRevenue - totalExpenses;
    const avgBill = jobs.length > 0 ? totalRevenue / jobs.length : 0;

    const popMap = new Map();
    for (const j of jobs) {
      const k = j.service_name || 'Service';
      if (!popMap.has(k)) popMap.set(k, { service: k, count: 0, revenue: 0 });
      const row = popMap.get(k);
      row.count += 1;
      row.revenue += Number(j.bill_amount_lkr || 0);
    }
    const popularServices = Array.from(popMap.values()).sort((a, b) => b.count - a.count || b.revenue - a.revenue);

    // Monthly revenue vs expense overview
    const monthlyMap = new Map();
    for (const j of jobs) {
      const m = String(j.job_date).slice(0, 7);
      if (!monthlyMap.has(m)) monthlyMap.set(m, { month: m, revenue: 0, expenses: 0 });
      monthlyMap.get(m).revenue += Number(j.bill_amount_lkr || 0);
    }
    for (const ex of expenses) {
      const m = String(ex.expense_date).slice(0, 7);
      if (!monthlyMap.has(m)) monthlyMap.set(m, { month: m, revenue: 0, expenses: 0 });
      monthlyMap.get(m).expenses += Number(ex.amount_lkr || 0);
    }
    const monthlyRows = Array.from(monthlyMap.values()).sort((a, b) => a.month.localeCompare(b.month));

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div><h2>Business Performance</h2><p>Calculated strictly from logged job &amp; expense records</p></div>
          ${headerActions}
        </div>
        <div class="kpi-grid-5">
          <article class="kpi-card"><div class="kpi-label">Completed Jobs</div><div class="kpi-value">${formatNumber(jobs.length)}</div><div class="kpi-sub">In selected range</div></article>
          <article class="kpi-card"><div class="kpi-label">Total Revenue</div><div class="kpi-value">${formatCurrencyLkr(totalRevenue)}</div><div class="kpi-sub">Gross job billing</div></article>
          <article class="kpi-card"><div class="kpi-label">Avg Customer Bill</div><div class="kpi-value">${formatCurrencyLkr(avgBill)}</div><div class="kpi-sub">Per completed job</div></article>
          <article class="kpi-card"><div class="kpi-label">Total Expenses</div><div class="kpi-value">${formatCurrencyLkr(totalExpenses)}</div><div class="kpi-sub">${formatNumber(expenses.length)} expense entries</div></article>
          <article class="kpi-card"><div class="kpi-label">Net Profit</div><div class="kpi-value">${formatCurrencyLkr(netProfit)}</div><div class="kpi-sub">Revenue minus expenses</div></article>
        </div>
      </div>

      <div class="analytics-grid-equal">
        <div class="card">
          <div class="card-header"><div><h2>Monthly Revenue, Expense &amp; Profit</h2><p>Monthly comparison (LKR)</p></div></div>
          <div class="chart-box chart-box-sm"><canvas id="an-biz-monthly-chart"></canvas></div>
        </div>

        <div class="card">
          <div class="card-header"><div><h2>Most Popular Services</h2><p>By completed job count</p></div></div>
          <div class="analytics-table-wrap">
            ${
              popularServices.length
                ? `<table class="analytics-table">
                    <thead><tr><th>Service</th><th class="num">Jobs</th><th class="num">Revenue</th></tr></thead>
                    <tbody>${popularServices
                      .map(
                        (s) =>
                          `<tr><td><strong>${escapeHtml(s.service)}</strong></td><td class="num">${formatNumber(s.count)}</td><td class="num">${formatCurrencyLkr(s.revenue)}</td></tr>`
                      )
                      .join('')}</tbody>
                  </table>`
                : '<p class="empty-muted">No completed jobs logged.</p>'
            }
          </div>
        </div>
      </div>

      <div class="analytics-grid-equal">
        <div class="card">
          <div class="card-header"><div><h2>Recent Completed Jobs</h2><p>Latest logged entries</p></div></div>
          <div class="analytics-table-wrap">
            ${
              jobs.length
                ? `<table class="analytics-table">
                    <thead><tr><th>Date</th><th>Service / Vehicle</th><th class="num">Amount</th><th class="num">Action</th></tr></thead>
                    <tbody>${jobs
                      .slice(0, 15)
                      .map(
                        (j) =>
                          `<tr><td>${escapeHtml(j.job_date)}</td><td><strong>${escapeHtml(j.service_name)}</strong>${j.vehicle_label ? ` <small>(${escapeHtml(j.vehicle_label)})</small>` : ''}</td><td class="num">${formatCurrencyLkr(j.bill_amount_lkr)}</td><td class="num"><button type="button" class="btn btn-danger btn-sm" data-del-job="${escapeHtml(j.id)}">Delete</button></td></tr>`
                      )
                      .join('')}</tbody>
                  </table>`
                : '<p class="empty-muted">No job records in this period.</p>'
            }
          </div>
        </div>

        <div class="card">
          <div class="card-header"><div><h2>Recent Expenses</h2><p>Latest workshop expense entries</p></div></div>
          <div class="analytics-table-wrap">
            ${
              expenses.length
                ? `<table class="analytics-table">
                    <thead><tr><th>Date</th><th>Category / Description</th><th class="num">Amount</th><th class="num">Action</th></tr></thead>
                    <tbody>${expenses
                      .slice(0, 15)
                      .map(
                        (ex) =>
                          `<tr><td>${escapeHtml(ex.expense_date)}</td><td><strong>${escapeHtml(ex.category)}</strong> — ${escapeHtml(ex.description)}</td><td class="num">${formatCurrencyLkr(ex.amount_lkr)}</td><td class="num"><button type="button" class="btn btn-danger btn-sm" data-del-exp="${escapeHtml(ex.id)}">Delete</button></td></tr>`
                      )
                      .join('')}</tbody>
                  </table>`
                : '<p class="empty-muted">No expense records in this period.</p>'
            }
          </div>
        </div>
      </div>
    `;

    bindBusinessModalTriggers(container);

    container.querySelectorAll('[data-del-job]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!window.confirm('Delete this job record?')) return;
        const { error } = await supabase.from('analytics_jobs').delete().eq('id', btn.dataset.delJob);
        if (error) showToast(error.message, 'error');
        else {
          showToast('Job record deleted.', 'success');
          fetchAnalyticsData();
        }
      });
    });

    container.querySelectorAll('[data-del-exp]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!window.confirm('Delete this expense record?')) return;
        const { error } = await supabase.from('analytics_expenses').delete().eq('id', btn.dataset.delExp);
        if (error) showToast(error.message, 'error');
        else {
          showToast('Expense record deleted.', 'success');
          fetchAnalyticsData();
        }
      });
    });

    const ctx = root.querySelector('#an-biz-monthly-chart')?.getContext('2d');
    if (ctx && monthlyRows.length) {
      aState.charts.bizMonthly = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: monthlyRows.map((m) => m.month),
          datasets: [
            { label: 'Revenue', data: monthlyRows.map((m) => m.revenue), backgroundColor: '#08111f' },
            { label: 'Expenses', data: monthlyRows.map((m) => m.expenses), backgroundColor: '#94a3b8' },
            { label: 'Profit', data: monthlyRows.map((m) => m.revenue - m.expenses), backgroundColor: '#15803d' },
          ],
        },
        options: { responsive: true, maintainAspectRatio: false },
      });
    }
  }

  function bindBusinessModalTriggers(container) {
    container.querySelector('#an-open-job-modal')?.addEventListener('click', () => {
      const services = getServices() || [];
      const select = root.querySelector('#an-job-service');
      const options = services.map((s) => `<option value="${escapeHtml(s.title)}" data-sid="${escapeHtml(s.id)}">${escapeHtml(s.title)}</option>`);
      options.push('<option value="General A/C Service" data-sid="">General A/C Service</option>');
      select.innerHTML = options.join('');
      root.querySelector('#an-job-date').value = getColomboTodayIso();
      root.querySelector('#an-job-amount').value = '';
      root.querySelector('#an-job-vehicle').value = '';
      root.querySelector('#an-job-notes').value = '';
      root.querySelector('#an-job-modal').hidden = false;
    });

    container.querySelector('#an-open-exp-modal')?.addEventListener('click', () => {
      root.querySelector('#an-exp-date').value = getColomboTodayIso();
      root.querySelector('#an-exp-amount').value = '';
      root.querySelector('#an-exp-desc').value = '';
      root.querySelector('#an-expense-modal').hidden = false;
    });
  }

  async function handleSaveJob(e) {
    e.preventDefault();
    const btn = root.querySelector('#an-save-job-btn');
    btn.disabled = true;
    try {
      const select = root.querySelector('#an-job-service');
      const selectedOpt = select.options[select.selectedIndex];
      const serviceId = selectedOpt?.dataset?.sid || null;
      const user = getSessionUser();

      const { error } = await supabase.from('analytics_jobs').insert({
        job_date: root.querySelector('#an-job-date').value,
        service_id: serviceId || null,
        service_name: select.value,
        vehicle_label: root.querySelector('#an-job-vehicle').value.trim(),
        bill_amount_lkr: Number(root.querySelector('#an-job-amount').value),
        notes: root.querySelector('#an-job-notes').value.trim(),
        created_by: user?.id || null,
      });
      if (error) throw error;
      root.querySelector('#an-job-modal').hidden = true;
      showToast('Completed job logged.', 'success');
      await fetchAnalyticsData();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  }

  async function handleSaveExpense(e) {
    e.preventDefault();
    const btn = root.querySelector('#an-save-exp-btn');
    btn.disabled = true;
    try {
      const user = getSessionUser();
      const { error } = await supabase.from('analytics_expenses').insert({
        expense_date: root.querySelector('#an-exp-date').value,
        category: root.querySelector('#an-exp-category').value,
        description: root.querySelector('#an-exp-desc').value.trim(),
        amount_lkr: Number(root.querySelector('#an-exp-amount').value),
        created_by: user?.id || null,
      });
      if (error) throw error;
      root.querySelector('#an-expense-modal').hidden = true;
      showToast('Expense logged.', 'success');
      await fetchAnalyticsData();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  }

  renderShell();

  return {
    onPanelOpened() {
      if (!aState.loadedOnce) {
        fetchAnalyticsData();
      }
    },
    refresh() {
      return fetchAnalyticsData();
    },
  };
}
