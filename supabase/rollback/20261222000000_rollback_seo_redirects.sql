-- =============================================================================
-- Rollback: undo supabase/migrations/20261222000000_seo_redirects.sql
-- =============================================================================
-- Removes the redirects table (and every redirect in it) and the three optional
-- site_settings columns. Nothing else is touched. The website keeps working: the page
-- function treats a missing redirects table as "no redirects".
-- =============================================================================
BEGIN;
DROP TABLE IF EXISTS public.redirects;
ALTER TABLE public.site_settings DROP CONSTRAINT IF EXISTS site_settings_ga_measurement_id_format;
ALTER TABLE public.site_settings DROP CONSTRAINT IF EXISTS site_settings_google_site_verification_format;
ALTER TABLE public.site_settings DROP COLUMN IF EXISTS google_site_verification;
ALTER TABLE public.site_settings DROP COLUMN IF EXISTS ga_measurement_id;
ALTER TABLE public.site_settings DROP COLUMN IF EXISTS analytics_enabled;
DELETE FROM cms_private.applied_migrations WHERE id = '20261222000000_seo_redirects';
COMMIT;
