-- =============================================================================
-- Phase 3, Stage 1 - read-only proof that pre-existing data is unchanged
-- =============================================================================
-- SELECT only. Recomputes the 22 Dec baseline fingerprints while leaving out only
-- what Stage 1 added on purpose:
--   * site_settings: without the 3 new empty columns -> must equal dfc33976...
--   * public policies: without the 2 new redirects policies -> must equal 85ce4b92...
-- Both rows should show ok = true.
-- =============================================================================
SELECT 'site_settings unchanged apart from the 3 new columns' AS check_name,
       md5(coalesce(string_agg(t, '|' ORDER BY t), '')) = 'dfc3397621703ccd4f082309bfebcfd9' AS ok,
       (SELECT 'new columns: ' || coalesce(google_site_verification, 'empty') || ', ' || coalesce(ga_measurement_id, 'empty') || ', analytics ' || analytics_enabled FROM public.site_settings LIMIT 1) AS detail
FROM (SELECT (to_jsonb(s) - 'google_site_verification' - 'ga_measurement_id' - 'analytics_enabled')::text AS t FROM public.site_settings s) x
UNION ALL
SELECT 'the original 35 public policies are unchanged',
       md5(string_agg(tablename || '.' || policyname || ':' || cmd || ':' || coalesce(qual, '') || coalesce(with_check, ''), '|'
           ORDER BY tablename, policyname)) = '85ce4b925e7c317f6e225c7ccad13c1a',
       count(*)::text || ' policies'
FROM pg_policies WHERE schemaname = 'public' AND tablename <> 'redirects';
