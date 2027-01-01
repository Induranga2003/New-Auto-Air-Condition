# Analytics Module Setup Guide (GA4, Google Search Console & Supabase)

The **Analytics** section in `/admin/` works immediately with your existing Supabase database and can optionally connect to **Google Analytics 4 (GA4)** and **Google Search Console (GSC)** via a secure server-side Vercel API endpoint ([api/analytics.js](api/analytics.js)).

---

## 1. Run the Analytics SQL Migration (Supabase)

In **Supabase Dashboard → SQL Editor**, run:
- `supabase/migrations/004_analytics_schema.sql`

This creates three separate analytics tables (without modifying any existing tables):
- `public.analytics_events` — privacy-safe, non-PII page views and interaction clicks (`phone_click`, `whatsapp_click`, `directions_click`, `booking_submit`). Public visitors can only `INSERT`; only active admins can `SELECT`.
- `public.analytics_jobs` — completed workshop jobs (date, service, vehicle model, bill amount LKR) for Business Performance. Strictly admin-only via RLS.
- `public.analytics_expenses` — workshop expense entries for monthly expense & profit overview. Strictly admin-only via RLS.

---

## 2. Enable Google Analytics 4 Tracking & Reporting (Optional)

1. In [Google Analytics](https://analytics.google.com/), create a GA4 Property for `https://newautoac.lk` and copy:
   - **Measurement ID** (looks like `G-XXXXXXXXXX`)
   - **Property ID** (numeric ID in *Admin → Property Details*, e.g. `123456789`)
2. Add the Measurement ID to Vercel & `.env.local` (frontend safe):
   - `VITE_GA4_MEASUREMENT_ID=G-XXXXXXXXXX`

---

## 3. Enable Server-Side GA4 Data API & Google Search Console API (Optional)

Because Google Service Account private keys must **never** be exposed in frontend JavaScript, [api/analytics.js](api/analytics.js) runs server-side on Vercel and validates the admin's Supabase JWT before querying Google APIs.

1. In **Google Cloud Console**:
   - Create/select a project and enable **Google Analytics Data API** and **Google Search Console API**.
   - Create a **Service Account** and generate a JSON key.
2. Grant the Service Account email (`...@...iam.gserviceaccount.com`) read access:
   - **Google Analytics 4:** *Admin → Property Access Management → Add users* → **Viewer**.
   - **Google Search Console:** *Settings → Users and permissions → Add user* → **Restricted** (on your verified property, e.g. `https://newautoac.lk/` or `sc-domain:newautoac.lk`).
3. Add these **Server-Side** environment variables in **Vercel → Settings → Environment Variables** (mark as **Secret**, and do **not** prefix with `VITE_`):
   - `GA4_PROPERTY_ID` — your numeric GA4 property ID
   - `GSC_SITE_URL` — your Search Console property URL (e.g. `https://newautoac.lk/` or `sc-domain:newautoac.lk`)
   - `GOOGLE_CLIENT_EMAIL` — the `client_email` from your service account JSON
   - `GOOGLE_PRIVATE_KEY` — the `private_key` from your service account JSON
   - *(Optional)* `SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY` (server-side only; if omitted, `api/analytics.js` verifies the admin using the caller's own Supabase JWT and `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`).
4. Redeploy on Vercel.

---

## 4. What Works Without Google APIs

Even before connecting GA4 or Google Search Console:
- **Overview**, **Website Analytics**, and **Customer Analytics** automatically track and chart real visitors, unique visitors, page views, traffic sources, device breakdown, phone clicks, WhatsApp clicks, Google Maps direction clicks, and booking form submissions via Supabase `analytics_events`.
- **Business Performance** shows real completed jobs, revenue, average bill value, popular services, and monthly expenses/profit whenever you log records in the Business Performance tab (never showing fake placeholder numbers).
