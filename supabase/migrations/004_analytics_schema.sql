-- ============================================================================
-- New Auto Air Condition CMS - Analytics Schema & RLS Policies
-- Migration: 004_analytics_schema.sql
-- Independent analytics tables (does NOT alter existing CMS tables or policies)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. analytics_events
-- Stores privacy-safe, non-PII website visits & customer interaction events
-- ----------------------------------------------------------------------------
create table if not exists public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null check (
    event_type in ('page_view', 'phone_click', 'whatsapp_click', 'directions_click', 'booking_submit')
  ),
  page_path text not null default '/',
  page_title text default '',
  referrer_source text not null default 'Direct',
  device_type text not null default 'Desktop' check (device_type in ('Mobile', 'Tablet', 'Desktop')),
  visitor_id text not null,
  session_id text not null,
  is_new_visitor boolean not null default true,
  service_name text default '',
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_analytics_events_created_at
  on public.analytics_events (created_at desc);

create index if not exists idx_analytics_events_type_created
  on public.analytics_events (event_type, created_at desc);

-- ----------------------------------------------------------------------------
-- 2. analytics_jobs
-- Real completed workshop job records for Business Performance reporting
-- ----------------------------------------------------------------------------
create table if not exists public.analytics_jobs (
  id uuid primary key default gen_random_uuid(),
  job_date date not null default current_date,
  service_id uuid references public.services(id) on delete set null,
  service_name text not null,
  vehicle_label text default '',
  bill_amount_lkr numeric(12, 2) not null check (bill_amount_lkr >= 0),
  notes text default '',
  created_by uuid references public.admin_users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_analytics_jobs_date
  on public.analytics_jobs (job_date desc);

create trigger trg_analytics_jobs_updated_at
  before update on public.analytics_jobs
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. analytics_expenses
-- Real workshop expense records for monthly expense & profit overview
-- ----------------------------------------------------------------------------
create table if not exists public.analytics_expenses (
  id uuid primary key default gen_random_uuid(),
  expense_date date not null default current_date,
  category text not null default 'Parts & Refrigerant',
  description text not null,
  amount_lkr numeric(12, 2) not null check (amount_lkr >= 0),
  created_by uuid references public.admin_users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_analytics_expenses_date
  on public.analytics_expenses (expense_date desc);

create trigger trg_analytics_expenses_updated_at
  before update on public.analytics_expenses
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Grants & Row Level Security (RLS)
-- ----------------------------------------------------------------------------
alter table public.analytics_events enable row level security;
alter table public.analytics_jobs enable row level security;
alter table public.analytics_expenses enable row level security;

-- analytics_events: public visitors may INSERT anonymized events only;
-- only authorized admins may SELECT or DELETE.
revoke all on public.analytics_events from anon, authenticated, public;
grant insert on public.analytics_events to anon, authenticated;
grant select, delete on public.analytics_events to authenticated;

drop policy if exists "Public can log anonymized analytics events" on public.analytics_events;
create policy "Public can log anonymized analytics events"
  on public.analytics_events
  for insert
  to anon, authenticated
  with check (char_length(visitor_id) between 6 and 128 and char_length(session_id) between 6 and 128);

drop policy if exists "Only admins can view analytics events" on public.analytics_events;
create policy "Only admins can view analytics events"
  on public.analytics_events
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Only admins can delete analytics events" on public.analytics_events;
create policy "Only admins can delete analytics events"
  on public.analytics_events
  for delete
  to authenticated
  using (public.is_admin());

-- analytics_jobs: strictly admin-only
revoke all on public.analytics_jobs from anon, authenticated, public;
grant select, insert, update, delete on public.analytics_jobs to authenticated;

drop policy if exists "Only admins can manage completed jobs" on public.analytics_jobs;
create policy "Only admins can manage completed jobs"
  on public.analytics_jobs
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- analytics_expenses: strictly admin-only
revoke all on public.analytics_expenses from anon, authenticated, public;
grant select, insert, update, delete on public.analytics_expenses to authenticated;

drop policy if exists "Only admins can manage workshop expenses" on public.analytics_expenses;
create policy "Only admins can manage workshop expenses"
  on public.analytics_expenses
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
