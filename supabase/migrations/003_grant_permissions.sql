-- ============================================================================
-- New Auto Air Condition CMS - Table & Sequence Grants Fix
-- Run this in Supabase SQL Editor if you encounter:
--   "permission denied for table admin_users" (or any CMS table)
-- ============================================================================

grant usage on schema public to anon, authenticated;

-- admin_users: authenticated admins only (never anon)
revoke all on public.admin_users from anon, public;
grant select, update on public.admin_users to authenticated;

-- Public read tables + authenticated write (gated by RLS public.is_admin())
grant select on public.business_settings to anon;
grant select, insert, update, delete on public.business_settings to authenticated;

grant select on public.business_hours to anon;
grant select, insert, update, delete on public.business_hours to authenticated;

grant select on public.services to anon;
grant select, insert, update, delete on public.services to authenticated;

grant select on public.gallery_images to anon;
grant select, insert, update, delete on public.gallery_images to authenticated;

grant select on public.homepage_content to anon;
grant select, insert, update, delete on public.homepage_content to authenticated;

grant select on public.announcements to anon;
grant select, insert, update, delete on public.announcements to authenticated;

-- Sequences (required for business_hours serial id upserts)
grant usage, select on all sequences in schema public to authenticated;
