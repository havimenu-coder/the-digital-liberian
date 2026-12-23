-- =============================================================================
-- Phase 3, Stage 1 - read-only pre-flight check (run BEFORE the migration)
-- =============================================================================
-- SELECT only. Every row should show ok = true before applying
-- supabase/migrations/20261222000000_seo_redirects.sql.
-- =============================================================================
SELECT 'Phase 1 foundation applied' AS check_name,
       EXISTS (SELECT 1 FROM cms_private.applied_migrations WHERE id = '20261221000000_cms_foundation') AS ok
UNION ALL SELECT 'cms_private.is_admin() exists', to_regprocedure('cms_private.is_admin()') IS NOT NULL
UNION ALL SELECT 'redirects table not present yet (or already from this migration)',
       to_regclass('public.redirects') IS NULL
       OR EXISTS (SELECT 1 FROM cms_private.applied_migrations WHERE id = '20261222000000_seo_redirects')
UNION ALL SELECT 'site_settings has exactly 1 row', (SELECT count(*) FROM public.site_settings) = 1
UNION ALL SELECT 'no conflicting site_settings columns',
       NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'site_settings'
                    AND column_name IN ('google_site_verification', 'ga_measurement_id', 'analytics_enabled')
                    AND NOT EXISTS (SELECT 1 FROM cms_private.applied_migrations WHERE id = '20261222000000_seo_redirects'));
