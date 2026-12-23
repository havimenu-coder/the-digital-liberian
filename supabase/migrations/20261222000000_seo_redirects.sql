-- =============================================================================
-- The Digital Librarian - Phase 3, Stage 1: redirects and SEO settings
-- =============================================================================
-- Adds:
--   * public.redirects       old address -> new address, managed in the admin
--                            (Admin -> Redirects) and used by the page function.
--   * three optional columns on public.site_settings:
--       google_site_verification  Search Console HTML-tag code (empty = none)
--       ga_measurement_id         Google Analytics 4 measurement ID (G-XXXX)
--       analytics_enabled         false by default: tracking stays OFF until approved
--
-- Safety properties (same rules as the Phase 1 migration)
--   * Transactional: any error rolls everything back - nothing changes.
--   * Repeatable: IF NOT EXISTS / policies dropped and recreated by name.
--   * Non-destructive: no DROP TABLE, TRUNCATE, DELETE or UPDATE of existing rows.
--     The only change to an existing table is ADD COLUMN IF NOT EXISTS on
--     site_settings, with safe defaults.
--   * Existing security policies are not modified. The new table gets its own:
--     visitors may read ACTIVE redirects only; only administrators may change them.
--
-- Requires the Phase 1 CMS foundation (20261221000000_cms_foundation).
-- Content (the initial redirects) is in supabase/seed/20261222000001_redirects.sql.
-- =============================================================================

BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '60s';

-- 0. Preconditions --------------------------------------------------------------
DO $$
BEGIN
  IF to_regprocedure('cms_private.is_admin()') IS NULL OR to_regprocedure('cms_private.set_updated_at()') IS NULL THEN
    RAISE EXCEPTION 'The Phase 1 CMS foundation migration is required first. Nothing was changed.';
  END IF;
  IF to_regclass('public.site_settings') IS NULL THEN
    RAISE EXCEPTION 'public.site_settings is missing. Nothing was changed.';
  END IF;
  -- If redirects already exists (a re-run), it must have the expected columns.
  IF to_regclass('public.redirects') IS NOT NULL AND (
       SELECT count(*) FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'redirects'
          AND column_name IN ('id', 'source_path', 'target', 'status_code', 'is_active', 'note', 'created_at', 'updated_at')
     ) <> 8 THEN
    RAISE EXCEPTION 'public.redirects exists with an unexpected structure. Nothing was changed.';
  END IF;
END
$$;

-- 1. Redirects table ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.redirects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Normalised old address: starts with "/", lower case, no trailing slash, no query.
  source_path text NOT NULL
    CHECK (source_path ~ '^/[^?#\s]*$' AND source_path = lower(source_path)
           AND (source_path = '/' OR source_path !~ '/$') AND source_path !~ '^/(api|admin)(/|$)'),
  -- A site path ("/...") or an https address. Never "//host" or other schemes.
  target text NOT NULL CHECK (target ~ '^(/(?!/)\S*|https://\S+)$'),
  status_code smallint NOT NULL DEFAULT 301 CHECK (status_code IN (301, 302, 307, 308)),
  is_active boolean NOT NULL DEFAULT true,
  note text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);
CREATE UNIQUE INDEX IF NOT EXISTS redirects_source_path_key ON public.redirects (source_path);

DROP TRIGGER IF EXISTS set_updated_at ON public.redirects;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.redirects FOR EACH ROW EXECUTE FUNCTION cms_private.set_updated_at();

ALTER TABLE public.redirects ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS cms_public_read ON public.redirects;
DROP POLICY IF EXISTS cms_admin_all ON public.redirects;
CREATE POLICY cms_public_read ON public.redirects FOR SELECT TO anon, authenticated USING (is_active = true);
CREATE POLICY cms_admin_all ON public.redirects FOR ALL TO authenticated
  USING (cms_private.is_admin()) WITH CHECK (cms_private.is_admin());

REVOKE ALL ON TABLE public.redirects FROM anon, authenticated;
GRANT SELECT ON TABLE public.redirects TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.redirects TO authenticated;
GRANT ALL ON TABLE public.redirects TO service_role;

-- 2. SEO / analytics settings (optional, off by default) -------------------------
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS google_site_verification text;
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS ga_measurement_id text;
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS analytics_enabled boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'site_settings_ga_measurement_id_format') THEN
    ALTER TABLE public.site_settings ADD CONSTRAINT site_settings_ga_measurement_id_format
      CHECK (ga_measurement_id IS NULL OR ga_measurement_id = '' OR ga_measurement_id ~ '^G-[A-Z0-9]{4,20}$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'site_settings_google_site_verification_format') THEN
    ALTER TABLE public.site_settings ADD CONSTRAINT site_settings_google_site_verification_format
      CHECK (google_site_verification IS NULL OR google_site_verification = '' OR google_site_verification ~ '^[A-Za-z0-9_-]{10,100}$');
  END IF;
END
$$;

-- 3. Self-check -------------------------------------------------------------------
DO $$
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.redirects'::regclass) THEN
    RAISE EXCEPTION 'Self-check failed: RLS not enabled on redirects';
  END IF;
  IF (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'redirects') <> 2 THEN
    RAISE EXCEPTION 'Self-check failed: redirects must have exactly 2 policies';
  END IF;
  IF has_table_privilege('anon', 'public.redirects', 'INSERT') OR has_table_privilege('anon', 'public.redirects', 'UPDATE')
     OR has_table_privilege('anon', 'public.redirects', 'DELETE') THEN
    RAISE EXCEPTION 'Self-check failed: visitors must not be able to change redirects';
  END IF;
  IF (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'site_settings'
       AND column_name IN ('google_site_verification', 'ga_measurement_id', 'analytics_enabled')) <> 3 THEN
    RAISE EXCEPTION 'Self-check failed: site_settings columns missing';
  END IF;
END
$$;

INSERT INTO cms_private.applied_migrations (id) VALUES ('20261222000000_seo_redirects') ON CONFLICT (id) DO NOTHING;

COMMIT;
