-- =============================================================================
-- Phase 3, Stage 1 - read-only verification (run AFTER migration + seed)
-- =============================================================================
-- SELECT only. Every row should show ok = true.
-- =============================================================================
SELECT 'migration recorded' AS check_name,
       EXISTS (SELECT 1 FROM cms_private.applied_migrations WHERE id = '20261222000000_seo_redirects') AS ok, NULL::text AS detail
UNION ALL SELECT 'redirects: RLS enabled', (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.redirects'::regclass), NULL
UNION ALL SELECT 'redirects: exactly 2 policies (public read of active rows, admin all)',
       (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'redirects') = 2,
       (SELECT string_agg(policyname || ':' || cmd, ', ' ORDER BY policyname) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'redirects')
UNION ALL SELECT 'redirects: visitors can read but not change',
       has_table_privilege('anon', 'public.redirects', 'SELECT')
       AND NOT has_table_privilege('anon', 'public.redirects', 'INSERT')
       AND NOT has_table_privilege('anon', 'public.redirects', 'UPDATE')
       AND NOT has_table_privilege('anon', 'public.redirects', 'DELETE'), NULL
UNION ALL SELECT 'redirects: seeded rows (24, 23 active)',
       (SELECT count(*) FROM public.redirects) >= 24 AND (SELECT count(*) FROM public.redirects WHERE is_active) >= 23,
       (SELECT count(*) || ' rows, ' || count(*) FILTER (WHERE is_active) || ' active' FROM public.redirects)
UNION ALL SELECT 'site_settings: new columns present',
       (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'site_settings'
         AND column_name IN ('google_site_verification', 'ga_measurement_id', 'analytics_enabled')) = 3, NULL
UNION ALL SELECT 'analytics is OFF', NOT EXISTS (SELECT 1 FROM public.site_settings WHERE analytics_enabled), NULL
UNION ALL SELECT 'existing tables still have their policies (35 public policies + 2 new = 37)',
       (SELECT count(*) FROM pg_policies WHERE schemaname = 'public') = 37,
       (SELECT count(*)::text FROM pg_policies WHERE schemaname = 'public');
