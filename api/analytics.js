import crypto from 'node:crypto';

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GA4_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';
const GSC_SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.end(JSON.stringify(body));
}

function isIsoDate(val) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(val || ''));
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function getGoogleCredentials() {
  const rawJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (parsed.client_email && parsed.private_key) {
        return {
          clientEmail: parsed.client_email,
          privateKey: String(parsed.private_key).replace(/\\n/g, '\n'),
        };
      }
    } catch {
      return null;
    }
  }

  const clientEmail = (process.env.GOOGLE_CLIENT_EMAIL || '').trim();
  const privateKey = (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();
  if (clientEmail && privateKey) {
    return { clientEmail, privateKey };
  }
  return null;
}

async function getGoogleAccessToken(credentials, scopes) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: credentials.clientEmail,
      scope: scopes.join(' '),
      aud: GOOGLE_TOKEN_URL,
      exp: now + 3600,
      iat: now,
    })
  );

  const unsigned = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  const signature = base64UrlEncode(signer.sign(credentials.privateKey));
  const assertion = `${unsigned}.${signature}`;

  const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  const data = await tokenRes.json();
  if (!tokenRes.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || 'Failed to obtain Google OAuth token');
  }
  return data.access_token;
}

async function verifyAdminRequest(req) {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return { ok: false, status: 401, error: 'Missing authorization token.' };
  }
  const accessToken = match[1].trim();

  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const supabaseApiKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  if (!supabaseUrl || !supabaseApiKey) {
    return { ok: false, status: 500, error: 'Supabase environment variables are not configured on server.' };
  }

  // 1. Validate JWT via Supabase Auth
  const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: {
      apikey: supabaseApiKey,
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (!userRes.ok) {
    return { ok: false, status: 401, error: 'Invalid or expired administrator session.' };
  }
  const user = await userRes.json();
  if (!user?.id) {
    return { ok: false, status: 401, error: 'Invalid user session.' };
  }

  // 2. Verify active admin role in public.admin_users
  const adminCheckRes = await fetch(
    `${supabaseUrl}/rest/v1/admin_users?id=eq.${encodeURIComponent(user.id)}&is_active=eq.true&select=id,role`,
    {
      headers: {
        apikey: supabaseApiKey,
        Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY || accessToken}`,
      },
    }
  );
  if (!adminCheckRes.ok) {
    return { ok: false, status: 403, error: 'Unable to verify administrator privileges.' };
  }
  const adminRows = await adminCheckRes.json();
  if (!Array.isArray(adminRows) || adminRows.length === 0) {
    return { ok: false, status: 403, error: 'Access denied: active administrator privileges required.' };
  }

  return { ok: true, user };
}

async function runGa4Report(propertyId, accessToken, body) {
  const url = `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(propertyId)}:runReport`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || `GA4 API error (${res.status})`);
  }
  return data;
}

async function fetchGa4Metrics(propertyId, accessToken, startDate, endDate) {
  const dateRanges = [{ startDate, endDate }];
  const [dailyReport, pagesReport, sourcesReport, devicesReport, eventsReport] = await Promise.all([
    runGa4Report(propertyId, accessToken, {
      dateRanges,
      dimensions: [{ name: 'date' }],
      metrics: [
        { name: 'sessions' },
        { name: 'totalUsers' },
        { name: 'screenPageViews' },
        { name: 'newUsers' },
      ],
      metricAggregations: ['TOTAL'],
      orderBys: [{ dimension: { dimensionName: 'date' } }],
    }),
    runGa4Report(propertyId, accessToken, {
      dateRanges,
      dimensions: [{ name: 'pagePath' }],
      metrics: [{ name: 'screenPageViews' }, { name: 'totalUsers' }],
      orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
      limit: 12,
    }),
    runGa4Report(propertyId, accessToken, {
      dateRanges,
      dimensions: [{ name: 'sessionSource' }, { name: 'sessionDefaultChannelGroup' }],
      metrics: [{ name: 'sessions' }, { name: 'totalUsers' }],
      orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
      limit: 12,
    }),
    runGa4Report(propertyId, accessToken, {
      dateRanges,
      dimensions: [{ name: 'deviceCategory' }],
      metrics: [{ name: 'totalUsers' }, { name: 'sessions' }],
      orderBys: [{ metric: { metricName: 'totalUsers' }, desc: true }],
    }),
    runGa4Report(propertyId, accessToken, {
      dateRanges,
      dimensions: [{ name: 'eventName' }],
      metrics: [{ name: 'eventCount' }],
      dimensionFilter: {
        filter: {
          fieldName: 'eventName',
          inListFilter: {
            values: ['phone_click', 'whatsapp_click', 'directions_click', 'booking_submit'],
          },
        },
      },
    }),
  ]);

  const daily = (dailyReport.rows || []).map((r) => {
    const raw = r.dimensionValues?.[0]?.value || '';
    const formattedDate = raw.length === 8 ? `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}` : raw;
    return {
      date: formattedDate,
      sessions: Number(r.metricValues?.[0]?.value || 0),
      users: Number(r.metricValues?.[1]?.value || 0),
      pageViews: Number(r.metricValues?.[2]?.value || 0),
      newUsers: Number(r.metricValues?.[3]?.value || 0),
    };
  });

  const aggRow = dailyReport.totals?.[0]?.metricValues;
  const totals = aggRow
    ? {
        sessions: Number(aggRow[0]?.value || 0),
        users: Number(aggRow[1]?.value || 0),
        pageViews: Number(aggRow[2]?.value || 0),
        newUsers: Number(aggRow[3]?.value || 0),
      }
    : daily.reduce(
        (acc, d) => {
          acc.sessions += d.sessions;
          acc.users += d.users;
          acc.pageViews += d.pageViews;
          acc.newUsers += d.newUsers;
          return acc;
        },
        { sessions: 0, users: 0, pageViews: 0, newUsers: 0 }
      );

  const returningUsers = Math.max(0, totals.users - totals.newUsers);

  const topPages = (pagesReport.rows || []).map((r) => ({
    path: r.dimensionValues?.[0]?.value || '/',
    pageViews: Number(r.metricValues?.[0]?.value || 0),
    users: Number(r.metricValues?.[1]?.value || 0),
  }));

  const sources = (sourcesReport.rows || []).map((r) => ({
    source: r.dimensionValues?.[0]?.value || '(direct)',
    channel: r.dimensionValues?.[1]?.value || 'Direct',
    sessions: Number(r.metricValues?.[0]?.value || 0),
    users: Number(r.metricValues?.[1]?.value || 0),
  }));

  const devices = (devicesReport.rows || []).map((r) => ({
    device: r.dimensionValues?.[0]?.value || 'desktop',
    users: Number(r.metricValues?.[0]?.value || 0),
    sessions: Number(r.metricValues?.[1]?.value || 0),
  }));

  const events = { phone_click: 0, whatsapp_click: 0, directions_click: 0, booking_submit: 0 };
  (eventsReport.rows || []).forEach((r) => {
    const name = r.dimensionValues?.[0]?.value;
    if (name && name in events) {
      events[name] = Number(r.metricValues?.[0]?.value || 0);
    }
  });

  return {
    configured: true,
    summary: {
      totalVisitors: totals.sessions,
      uniqueVisitors: totals.users,
      pageViews: totals.pageViews,
      newVisitors: totals.newUsers,
      returningVisitors: returningUsers,
    },
    daily,
    topPages,
    sources,
    devices,
    events,
  };
}

async function queryGsc(siteUrl, accessToken, payload) {
  const endpoint = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || `Search Console API error (${res.status})`);
  }
  return data.rows || [];
}

async function fetchGscMetrics(siteUrl, accessToken, startDate, endDate) {
  const [dailyRows, queryRows, pageRows] = await Promise.all([
    queryGsc(siteUrl, accessToken, { startDate, endDate, dimensions: ['date'], rowLimit: 500 }),
    queryGsc(siteUrl, accessToken, { startDate, endDate, dimensions: ['query'], rowLimit: 15 }),
    queryGsc(siteUrl, accessToken, { startDate, endDate, dimensions: ['page'], rowLimit: 15 }),
  ]);

  const daily = dailyRows.map((r) => ({
    date: r.keys?.[0] || '',
    clicks: Number(r.clicks || 0),
    impressions: Number(r.impressions || 0),
    ctr: Number(r.ctr || 0),
    position: Number(r.position || 0),
  }));

  const totals = daily.reduce(
    (acc, r) => {
      acc.clicks += r.clicks;
      acc.impressions += r.impressions;
      acc.posWeighted += r.position * r.impressions;
      return acc;
    },
    { clicks: 0, impressions: 0, posWeighted: 0 }
  );

  const avgCtr = totals.impressions > 0 ? totals.clicks / totals.impressions : 0;
  const avgPosition = totals.impressions > 0 ? totals.posWeighted / totals.impressions : 0;

  return {
    configured: true,
    summary: {
      clicks: totals.clicks,
      impressions: totals.impressions,
      ctr: avgCtr,
      position: avgPosition,
    },
    daily,
    topQueries: queryRows.map((r) => ({
      query: r.keys?.[0] || '',
      clicks: Number(r.clicks || 0),
      impressions: Number(r.impressions || 0),
      ctr: Number(r.ctr || 0),
      position: Number(r.position || 0),
    })),
    topPages: pageRows.map((r) => ({
      page: r.keys?.[0] || '',
      clicks: Number(r.clicks || 0),
      impressions: Number(r.impressions || 0),
      ctr: Number(r.ctr || 0),
      position: Number(r.position || 0),
    })),
  };
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return json(res, 405, { error: 'Method not allowed' });
  }

  const auth = await verifyAdminRequest(req);
  if (!auth.ok) {
    return json(res, auth.status, { error: auth.error });
  }

  const url = new URL(req.url, 'http://localhost');
  const startDate = url.searchParams.get('startDate');
  const endDate = url.searchParams.get('endDate');

  if (!isIsoDate(startDate) || !isIsoDate(endDate)) {
    return json(res, 400, { error: 'startDate and endDate query parameters (YYYY-MM-DD) are required.' });
  }

  const ga4PropertyId = (process.env.GA4_PROPERTY_ID || '').trim();
  const gscSiteUrl = (process.env.GSC_SITE_URL || '').trim();
  const credentials = getGoogleCredentials();

  const response = {
    range: { startDate, endDate },
    ga4: { configured: false, reason: 'GA4_PROPERTY_ID or Google Service Account credentials not configured.' },
    gsc: { configured: false, reason: 'GSC_SITE_URL or Google Service Account credentials not configured.' },
  };

  if (!credentials) {
    return json(res, 200, response);
  }

  const scopes = [];
  if (ga4PropertyId) scopes.push(GA4_SCOPE);
  if (gscSiteUrl) scopes.push(GSC_SCOPE);

  if (!scopes.length) {
    return json(res, 200, response);
  }

  let accessToken = null;
  try {
    accessToken = await getGoogleAccessToken(credentials, scopes);
  } catch (err) {
    response.ga4 = { configured: Boolean(ga4PropertyId), error: err.message };
    response.gsc = { configured: Boolean(gscSiteUrl), error: err.message };
    return json(res, 200, response);
  }

  await Promise.all([
    (async () => {
      if (!ga4PropertyId) return;
      try {
        response.ga4 = await fetchGa4Metrics(ga4PropertyId, accessToken, startDate, endDate);
      } catch (err) {
        response.ga4 = { configured: true, error: err.message };
      }
    })(),
    (async () => {
      if (!gscSiteUrl) return;
      try {
        response.gsc = await fetchGscMetrics(gscSiteUrl, accessToken, startDate, endDate);
      } catch (err) {
        response.gsc = { configured: true, error: err.message };
      }
    })(),
  ]);

  return json(res, 200, response);
}
