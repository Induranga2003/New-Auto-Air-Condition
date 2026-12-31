-- ============================================================================
-- New Auto Air Condition CMS - Initial Database Schema
-- Migration: 001_initial_schema.sql
-- ============================================================================

create extension if not exists "pgcrypto";

-- Automatic updated_at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. admin_users
-- Authorized administrators only (no public registration)
-- ----------------------------------------------------------------------------
create table if not exists public.admin_users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null default 'Administrator',
  role text not null default 'admin' check (role in ('admin', 'super_admin')),
  is_active boolean not null default true,
  last_login_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_admin_users_updated_at
  before update on public.admin_users
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. business_settings
-- Singleton row (id = 1) holding business info, closure rules & global SEO
-- ----------------------------------------------------------------------------
create table if not exists public.business_settings (
  id integer primary key default 1 check (id = 1),
  business_name text not null default 'New Auto Air Condition',
  tagline text not null default 'Vehicle air conditioning specialist · 30+ years experience · Gampaha',
  description text not null default '',
  years_experience text not null default '30+',
  phone_primary text not null default '077 663 5799',
  phone_secondary text default '033 222 8492',
  whatsapp_number text not null default '94776635799',
  email text default 'newautoaircondition@gmail.com',
  address_line text not null default '313/42, Walawwatta',
  city text not null default 'Gampaha',
  country text not null default 'Sri Lanka',
  service_areas text not null default 'Miriswatta, Yakkala, Ganemulla, Kadawatha, Kirillawala, Nittambuwa, Weliweriya, Balummahara, Udugampola',
  google_maps_url text not null default '',
  google_maps_embed_url text default '',
  google_reviews_url text default '',
  facebook_url text default '',
  website_url text not null default 'https://newautoac.lk',
  logo_url text default '/assets/logo.png',

  -- Holiday & closure configuration
  closed_on_sundays boolean not null default true,
  closed_on_poya_days boolean not null default true,
  next_poya_date date,
  poya_notice text default 'Closed on Poya Days',
  temp_closed boolean not null default false,
  temp_closure_title text default '',
  temp_closure_message text default '',
  temp_closure_until date,
  hours_summary_override text default '',

  -- Global SEO & Open Graph
  seo_title text not null default 'New Auto Air Condition | Car AC Repair & Gas Refill Gampaha',
  seo_description text not null default '',
  seo_keywords text default '',
  og_image_url text default 'https://newautoac.lk/og-image.jpg',

  updated_by uuid references public.admin_users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_business_settings_updated_at
  before update on public.business_settings
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. business_hours
-- Individual day-of-week schedule (0 = Sunday .. 6 = Saturday)
-- ----------------------------------------------------------------------------
create table if not exists public.business_hours (
  id serial primary key,
  day_of_week smallint not null unique check (day_of_week between 0 and 6),
  day_name text not null,
  short_name text not null,
  is_open boolean not null default true,
  open_time time not null default '08:30:00',
  close_time time not null default '17:00:00',
  note text default '',
  sort_order smallint not null default 0,
  updated_by uuid references public.admin_users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_business_hours_updated_at
  before update on public.business_hours
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. services
-- Editable list of workshop services with pricing, visibility, media & SEO
-- ----------------------------------------------------------------------------
create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  short_description text not null,
  full_description text default '',
  price_label text default '',
  price_amount numeric(10, 2),
  currency text not null default 'LKR',
  image_url text default '',
  image_alt text default '',
  storage_path text default '',
  page_url text default '',
  whatsapp_service_name text default '',
  display_order integer not null default 0,
  is_visible boolean not null default true,
  is_featured boolean not null default true,
  seo_title text default '',
  seo_description text default '',
  seo_keywords text default '',
  updated_by uuid references public.admin_users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_services_visible_order on public.services (is_visible, display_order);

create trigger trg_services_updated_at
  before update on public.services
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. gallery_images
-- Media library for workshop gallery, homepage banners, service images & OG
-- ----------------------------------------------------------------------------
create table if not exists public.gallery_images (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text default '',
  alt_text text not null default '',
  category text not null default 'vehicles' check (category in ('vehicles', 'refill', 'repairs', 'banner', 'service', 'other')),
  placement text not null default 'gallery' check (placement in ('gallery', 'banner', 'service', 'feature', 'og')),
  storage_path text default '',
  image_url text not null,
  width integer,
  height integer,
  file_size_bytes integer,
  mime_type text default 'image/webp',
  display_order integer not null default 0,
  is_published boolean not null default true,
  service_id uuid references public.services(id) on delete set null,
  uploaded_by uuid references public.admin_users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_gallery_placement_order on public.gallery_images (placement, is_published, display_order);

create trigger trg_gallery_images_updated_at
  before update on public.gallery_images
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. homepage_content
-- Singleton row (id = 1) for editable homepage sections, banners & CTAs
-- ----------------------------------------------------------------------------
create table if not exists public.homepage_content (
  id integer primary key default 1 check (id = 1),
  hero_eyebrow text not null default 'Vehicle air conditioning specialist · 30+ years experience · Gampaha',
  hero_heading text not null default 'Professional Car AC Repair &',
  hero_heading_accent text not null default 'Gas Refill in Gampaha.',
  hero_description text not null default '',
  hero_banner_url text not null default '/assets/images/hero-bay.jpg',
  hero_banner_alt text not null default 'Vehicles being serviced at New Auto Air Condition workshop in Walawwatta, Gampaha',
  hero_primary_cta_label text not null default 'Call 077 663 5799',
  hero_primary_cta_href text not null default 'tel:+94776635799',
  hero_secondary_cta_label text not null default 'Book on WhatsApp',
  hero_secondary_cta_href text not null default '#booking',
  hero_explore_label text not null default 'Explore services',

  about_eyebrow text not null default 'New Auto Air Condition · Gampaha',
  about_heading text not null default '30+ years of dedicated vehicle air conditioning expertise.',
  about_description text not null default '',
  about_cta_label text not null default 'Visit or contact our Gampaha workshop',

  services_eyebrow text not null default 'Auto A/C Services',
  services_heading text not null default 'Complete vehicle air conditioning repair & maintenance.',
  services_description text not null default 'Specialized auto A/C care for sedans, hatchbacks, SUVs, hybrids, vans and commercial vehicles.',

  feature_eyebrow text not null default 'A considered approach',
  feature_heading text not null default 'We start by finding the real cooling issue.',
  feature_description text not null default '',
  feature_image_url text not null default '/assets/images/hero-gauges.jpg',
  feature_image_alt text not null default 'Dual A/C manifold pressure gauges connected to a Toyota sedan for gas checking in Gampaha',
  feature_image_caption text not null default 'Pressure checks before refilling refrigerant.',

  gallery_eyebrow text not null default 'Workshop gallery',
  gallery_heading text not null default 'Real automotive A/C work across makes and models.',
  gallery_description text not null default '',

  area_eyebrow text not null default 'Service area',
  area_heading text not null default 'Car A/C service for Gampaha and nearby towns.',
  area_description text not null default '',

  updated_by uuid references public.admin_users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_homepage_content_updated_at
  before update on public.homepage_content
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. announcements
-- Promotional announcements, Poya & holiday notices, and closure alerts
-- ----------------------------------------------------------------------------
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  type text not null default 'promo' check (type in ('promo', 'holiday', 'closure', 'notice')),
  badge_label text default 'Notice',
  cta_label text default '',
  cta_url text default '',
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default true,
  show_on_banner boolean not null default true,
  priority integer not null default 0,
  updated_by uuid references public.admin_users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_announcements_active on public.announcements (is_active, priority desc, created_at desc);

create trigger trg_announcements_updated_at
  before update on public.announcements
  for each row execute function public.set_updated_at();
