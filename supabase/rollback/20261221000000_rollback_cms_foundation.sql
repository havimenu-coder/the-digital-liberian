-- =============================================================================
-- ROLLBACK of the schema migration 20261221000000_cms_foundation
-- =============================================================================
-- Removes the CMS tables, policies, helper functions and the empty 'media' bucket
-- created by the migration.
--
-- GUARDED: refuses to run (and changes nothing) if ANY of the 18 tables contains a
-- row or the 'media' bucket contains a file. Run the seed rollback first if the
-- seed was applied. This script can therefore never delete content.
-- One transaction: either everything below happens, or nothing changes.
-- =============================================================================

BEGIN;
SET LOCAL lock_timeout = '10s';

DO $$
DECLARE
  t text;
  n bigint;
  non_empty text := '';
BEGIN
  FOREACH t IN ARRAY ARRAY['site_settings', 'homepage_data', 'navigation_items', 'services', 'resources', 'ai_tools',
    'blog_posts', 'events', 'event_galleries', 'event_gallery_photos', 'initiatives', 'honorees', 'team_members',
    'testimonials', 'partners', 'pages', 'form_submissions', 'media_items'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('SELECT count(*) FROM public.%I', t) INTO n;
      IF n > 0 THEN non_empty := non_empty || format('%s (%s rows) ', t, n); END IF;
    END IF;
  END LOOP;
  IF non_empty <> '' THEN
    RAISE EXCEPTION 'Refusing to roll back: tables contain data: %. Nothing was changed.', non_empty;
  END IF;
  IF EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'media') THEN
    RAISE EXCEPTION 'Refusing to roll back: the media bucket contains files. Nothing was changed.';
  END IF;
END
$$;

DROP POLICY IF EXISTS cms_media_admin_select ON storage.objects;
DROP POLICY IF EXISTS cms_media_admin_insert ON storage.objects;
DROP POLICY IF EXISTS cms_media_admin_update ON storage.objects;
DROP POLICY IF EXISTS cms_media_admin_delete ON storage.objects;

-- Child table first (foreign key), then the rest. Tables are verified empty above.
DROP TABLE IF EXISTS public.event_gallery_photos;
DROP TABLE IF EXISTS public.event_galleries, public.site_settings, public.homepage_data, public.navigation_items,
  public.services, public.resources, public.ai_tools, public.blog_posts, public.events, public.initiatives,
  public.honorees, public.team_members, public.testimonials, public.partners, public.pages,
  public.form_submissions, public.media_items;

DROP SCHEMA IF EXISTS cms_private CASCADE;  -- is_admin(), set_updated_at(), applied_migrations

COMMIT;

-- The empty 'media' bucket is left in place on purpose: Supabase blocks deleting
-- storage rows directly in SQL. If it must go, delete it in the dashboard
-- (Storage -> media -> Delete bucket). It holds no files at this point.
