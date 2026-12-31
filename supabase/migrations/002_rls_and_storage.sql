-- ============================================================================
-- New Auto Air Condition CMS - Row Level Security & Storage Policies
-- Migration: 002_rls_and_storage.sql
-- ============================================================================

-- Helper function: checks if current authenticated user is an active admin
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users
    where id = auth.uid()
      and is_active = true
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- Schema, table & sequence role grants (RLS policies below still enforce row access)
grant usage on schema public to anon, authenticated;

revoke all on public.admin_users from anon, public;
grant select, update on public.admin_users to authenticated;

grant select on public.business_settings, public.business_hours, public.services, public.gallery_images, public.homepage_content, public.announcements to anon;
grant select, insert, update, delete on public.business_settings, public.business_hours, public.services, public.gallery_images, public.homepage_content, public.announcements to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Enable RLS on all CMS tables
alter table public.admin_users enable row level security;
alter table public.business_settings enable row level security;
alter table public.business_hours enable row level security;
alter table public.services enable row level security;
alter table public.gallery_images enable row level security;
alter table public.homepage_content enable row level security;
alter table public.announcements enable row level security;

-- ----------------------------------------------------------------------------
-- admin_users policies
-- No public read or registration; only authenticated admins can read/update own
-- ----------------------------------------------------------------------------
drop policy if exists "Admins can view own admin record" on public.admin_users;
create policy "Admins can view own admin record"
  on public.admin_users
  for select
  to authenticated
  using (auth.uid() = id or public.is_admin());

drop policy if exists "Admins can update own login timestamp" on public.admin_users;
create policy "Admins can update own login timestamp"
  on public.admin_users
  for update
  to authenticated
  using (auth.uid() = id and is_active = true)
  with check (auth.uid() = id and is_active = true);

-- ----------------------------------------------------------------------------
-- business_settings policies
-- ----------------------------------------------------------------------------
drop policy if exists "Public can read business settings" on public.business_settings;
create policy "Public can read business settings"
  on public.business_settings
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Admins can insert business settings" on public.business_settings;
create policy "Admins can insert business settings"
  on public.business_settings
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "Admins can update business settings" on public.business_settings;
create policy "Admins can update business settings"
  on public.business_settings
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- business_hours policies
-- ----------------------------------------------------------------------------
drop policy if exists "Public can read business hours" on public.business_hours;
create policy "Public can read business hours"
  on public.business_hours
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Admins can manage business hours" on public.business_hours;
create policy "Admins can manage business hours"
  on public.business_hours
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- services policies
-- ----------------------------------------------------------------------------
drop policy if exists "Public can read visible services" on public.services;
create policy "Public can read visible services"
  on public.services
  for select
  to anon, authenticated
  using (is_visible = true or public.is_admin());

drop policy if exists "Admins can manage services" on public.services;
create policy "Admins can manage services"
  on public.services
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- gallery_images policies
-- ----------------------------------------------------------------------------
drop policy if exists "Public can read published gallery images" on public.gallery_images;
create policy "Public can read published gallery images"
  on public.gallery_images
  for select
  to anon, authenticated
  using (is_published = true or public.is_admin());

drop policy if exists "Admins can manage gallery images" on public.gallery_images;
create policy "Admins can manage gallery images"
  on public.gallery_images
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- homepage_content policies
-- ----------------------------------------------------------------------------
drop policy if exists "Public can read homepage content" on public.homepage_content;
create policy "Public can read homepage content"
  on public.homepage_content
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Admins can insert homepage content" on public.homepage_content;
create policy "Admins can insert homepage content"
  on public.homepage_content
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "Admins can update homepage content" on public.homepage_content;
create policy "Admins can update homepage content"
  on public.homepage_content
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- announcements policies
-- ----------------------------------------------------------------------------
drop policy if exists "Public can read active announcements" on public.announcements;
create policy "Public can read active announcements"
  on public.announcements
  for select
  to anon, authenticated
  using (is_active = true or public.is_admin());

drop policy if exists "Admins can manage announcements" on public.announcements;
create policy "Admins can manage announcements"
  on public.announcements
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- Supabase Storage bucket & policies for website-media
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'website-media',
  'website-media',
  true,
  5242880, -- 5 MB max per uploaded file
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view website media" on storage.objects;
create policy "Public can view website media"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'website-media');

drop policy if exists "Admins can upload website media" on storage.objects;
create policy "Admins can upload website media"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'website-media' and public.is_admin());

drop policy if exists "Admins can update website media" on storage.objects;
create policy "Admins can update website media"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'website-media' and public.is_admin())
  with check (bucket_id = 'website-media' and public.is_admin());

drop policy if exists "Admins can delete website media" on storage.objects;
create policy "Admins can delete website media"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'website-media' and public.is_admin());
