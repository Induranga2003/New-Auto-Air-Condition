# New Auto Air Condition — Admin CMS Setup & Deployment Guide

This project connects your existing static website (`https://newautoac.lk`) to a **Supabase** backend (PostgreSQL + Auth + Storage) and adds a secure Admin Console at `/admin/`.

Any changes saved in `/admin/` reflect immediately on the live public website without rebuilding or redeploying.

---

## 1. Create Your Supabase Project

1. Sign in to [Supabase](https://supabase.com) and create a new project (choose a close region such as Singapore `ap-southeast-1`).
2. Wait for the database to finish provisioning.
3. Go to **Project Settings → API** and copy:
   - **Project URL** (`https://<project-ref>.supabase.co`)
   - **anon / public** key
   > **Security rule:** Never place the `service_role` key in `.env`, `.env.local`, Vite variables, or frontend JavaScript.

---

## 2. Run Database Migrations & Seed Data

Open **SQL Editor** in your Supabase Dashboard and execute the following three files in order:

1. `supabase/migrations/001_initial_schema.sql` — creates `admin_users`, `business_settings`, `business_hours`, `services`, `gallery_images`, `homepage_content`, and `announcements`.
2. `supabase/migrations/002_rls_and_storage.sql` — sets table/sequence grants, enables Row Level Security (RLS), creates `public.is_admin()`, configures strict admin-only write policies, and creates the `website-media` Storage bucket (5 MB limit, JPG/PNG/WebP/AVIF).
3. `supabase/migrations/003_grant_permissions.sql` — standalone role-grants script (run if you already ran `002` earlier or ever see `permission denied for table ...`).
4. `supabase/seed.sql` — populates your initial New Auto Air Condition business info, Mon–Sat opening hours, 5 core services, homepage copy, and 12 gallery items.

---

## 3. Configure Supabase Authentication (Admin Only, No Public Registration)

1. In Supabase Dashboard, go to **Authentication → Providers → Email**.
   - Disable **Allow new users to sign up** (recommended) so public visitors cannot register.
2. Go to **Authentication → Users → Add user → Create new user**:
   - Enter your admin email (e.g. `admin@newautoac.lk`) and a strong password.
   - Check **Auto Confirm User**.
3. Copy the new user's **User UID** from the Users table.
4. Run this SQL in **SQL Editor** to authorize that user as an active administrator:

```sql
insert into public.admin_users (id, email, full_name, role, is_active)
values (
  'PASTE-USER-UUID-HERE',
  'admin@newautoac.lk',
  'Workshop Administrator',
  'super_admin',
  true
);
```

> **Note:** Even if another user exists in `auth.users`, the Admin Dashboard and Supabase RLS policies block all access unless their UUID is present in `public.admin_users` with `is_active = true`.

---

## 4. Configure Local Environment Variables

1. Copy `.env.example` to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
2. Fill in your Supabase values in `.env.local`:
   ```env
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
   ```
3. Run locally:
   ```bash
   npm install
   npm run dev
   ```
4. Open:
   - Public site: `http://localhost:3000/`
   - Admin console: `http://localhost:3000/admin/`

---

## 5. Deploy to Vercel

1. Push your repository to GitHub/GitLab/Bitbucket (`.env` and `.env.local` are gitignored).
2. Import the project in **Vercel** (`vercel.json` is already configured for Vite):
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. In Vercel **Project Settings → Environment Variables**, add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Deploy!
5. After deployment, in Supabase Dashboard under **Authentication → URL Configuration**:
   - Set **Site URL** to `https://newautoac.lk`
   - Add `https://newautoac.lk/admin/` to **Redirect URLs**.

---

## 6. Using the Admin Dashboard (`/admin/`)

- **Overview:** Live Sri Lanka (`Asia/Colombo`) open/closed status, image & service counts, and recent updates.
- **Photo & Gallery:** Drag & drop multiple photos. Images are automatically resized (`<= 1800px`) and compressed to WebP/JPEG client-side with real upload progress indicators, preview before publishing, replace, delete, and one-click "Set Banner".
- **Business Info:** Update phone numbers, WhatsApp number, address, Google Maps links, Facebook URL, and email.
- **Opening Hours:** Enable/disable individual days, set opening/closing times, toggle Sunday & Poya Day closures, set next Poya Day date, or activate a Temporary Closure notice banner.
- **Services:** Add, edit, price, reorder, show/hide, or delete services.
- **Homepage & Notices:** Edit hero headline, banner image, section copy, CTA buttons, and promotional/holiday banners.
- **SEO & Open Graph:** Edit homepage title, meta description, keywords, Open Graph share image, and audit/edit image alt text inline.
