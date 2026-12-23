-- =============================================================================
-- Phase 3, Stage 1 - APPLY (one paste): pre-flight + migration + 24 redirects + verify
-- =============================================================================
-- Target: Supabase project nhoxhwmvetrtulcambbe (The Digital Librarian CMS).
-- Everything below runs in ONE transaction:
--   1. Pre-flight: stops with an error - and NOTHING changed - unless this is the
--      Digital Librarian CMS database (Phase 1 foundation present, site settings row,
--      no conflicting objects).
--   2. Migration (supabase/migrations/20261222000000_seo_redirects.sql).
--   3. Seed of the 24 redirects (supabase/seed/20261222000001_redirects.sql).
--   4. Commit, then the verification table is shown (every row should say ok = true).
-- Safe to run again: it changes nothing the second time.
-- Undo: supabase/rollback/20261222000001_rollback_redirects_seed.sql, then
--       supabase/rollback/20261222000000_rollback_seo_redirects.sql.
-- Assembled unchanged from the three reviewed scripts named above (tested together).
-- =============================================================================
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '120s';

-- 1. Pre-flight --------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('cms_private.applied_migrations') IS NULL THEN
    RAISE EXCEPTION 'Pre-flight: this is not the Digital Librarian CMS database (Phase 1 foundation not found). Nothing was changed.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM cms_private.applied_migrations WHERE id = '20261221000000_cms_foundation') THEN
    RAISE EXCEPTION 'Pre-flight: this is not the Digital Librarian CMS database (Phase 1 foundation not found). Nothing was changed.';
  END IF;
  IF (SELECT count(*) FROM public.site_settings) <> 1 THEN
    RAISE EXCEPTION 'Pre-flight: expected exactly 1 site_settings row. Nothing was changed.';
  END IF;
  IF to_regclass('public.redirects') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM cms_private.applied_migrations WHERE id = '20261222000000_seo_redirects') THEN
    RAISE EXCEPTION 'Pre-flight: a redirects table exists that this migration did not create. Nothing was changed.';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'site_settings'
              AND column_name IN ('google_site_verification', 'ga_measurement_id', 'analytics_enabled'))
     AND NOT EXISTS (SELECT 1 FROM cms_private.applied_migrations WHERE id = '20261222000000_seo_redirects') THEN
    RAISE EXCEPTION 'Pre-flight: site_settings already has columns this migration would add. Nothing was changed.';
  END IF;
END
$$;

-- 2. Migration ---------------------------------------------------------------------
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


-- 3. Seed: 24 redirects ------------------------------------------------------------
-- =============================================================================
-- Phase 3, Stage 1: initial redirects for old WordPress addresses
-- =============================================================================
-- Generated from docs/cms/phase3-audit/old-wordpress-urls.csv (category
-- "Requires redirect"). 24 rows; permanent (301) redirects to the matching new
-- page. Old ARTICLE addresses need no rows: the page function redirects /<slug>/ to
-- /blog/<slug> automatically once the article exists and is published.
--
-- Safe to re-run: existing rows (same source_path) are left unchanged.
-- Requires supabase/migrations/20261222000000_seo_redirects.sql.
-- =============================================================================

DO $$
BEGIN
  IF to_regclass('public.redirects') IS NULL THEN
    RAISE EXCEPTION 'Run the 20261222000000_seo_redirects migration first. Nothing was changed.';
  END IF;
END
$$;

INSERT INTO public.redirects (source_path, target, status_code, is_active, note) VALUES
  ('/upcoming-events', '/events', 301, true, 'Old WordPress address: Events listing'),
  ('/lsa', '/initiatives/librarian-spotlight-africa', 301, true, 'Old WordPress address: Same programme page'),
  ('/contact-us', '/contact', 301, true, 'Old WordPress address: Old contact page; same purpose'),
  ('/blog1', '/blog', 301, true, 'Old WordPress address: Old blog listing'),
  ('/lame-resources', '/lam-resources', 301, true, 'Old WordPress address: Same workshop materials (8 PDFs, all now on LAM Resources)'),
  ('/responsible-ai-workshop-resourc', '/responsible-ai-resources', 301, false, 'Old WordPress address: Duplicate "Copy" of Responsible AI Resources; redirect once that page is restored'),
  ('/eventz', '/events', 301, true, 'Old WordPress address: Events listing'),
  ('/lame-registration', '/lam-resources', 301, true, 'Old WordPress address: Registration for the past LAM workshop (closed); same programme'),
  ('/upskilling-centre', '/upskilling-library', 301, true, 'Old WordPress address: Replaced by Upskilling Library'),
  ('/resources/productivity-tools', '/upskilling-library#ai-tools', 301, true, 'Old WordPress address: Productivity tools list replaced by the AI Productivity Tools Directory'),
  ('/resources', '/upskilling-library', 301, true, 'Old WordPress address: Resources hub replaced by Upskilling Library'),
  ('/category/uncategorized', '/blog', 301, true, 'Old WordPress address: No genuine articles in this category; blog home'),
  ('/category/branding', '/blog?category=Branding', 301, true, 'Old WordPress address: Blog filtered by "Branding"'),
  ('/category/marketing', '/blog', 301, true, 'Old WordPress address: No genuine articles in this category; blog home'),
  ('/category/education', '/blog?category=Education', 301, true, 'Old WordPress address: Blog filtered by "Education"'),
  ('/category/events', '/blog?category=Events', 301, true, 'Old WordPress address: Blog filtered by "Events"'),
  ('/category/librarian-spotlight', '/blog?category=Librarian%20Spotlight', 301, true, 'Old WordPress address: Blog filtered by "Librarian Spotlight"'),
  ('/category/news', '/blog?category=News', 301, true, 'Old WordPress address: Blog filtered by "News"'),
  ('/category/personal-development', '/blog?category=Personal%20Development', 301, true, 'Old WordPress address: Blog filtered by "Personal Development"'),
  ('/category/personal-development/work-productivity', '/blog?category=Work%20Productivity', 301, true, 'Old WordPress address: Blog filtered by "Work Productivity"'),
  ('/category/education/library', '/blog?category=Library', 301, true, 'Old WordPress address: Blog filtered by "Library"'),
  ('/category/artificial-intelligence', '/blog?category=Artificial%20Intelligence', 301, true, 'Old WordPress address: Blog filtered by "Artificial Intelligence"'),
  ('/category/research', '/blog?category=Research', 301, true, 'Old WordPress address: Blog filtered by "Research"'),
  ('/category/ict', '/blog?category=ICT', 301, true, 'Old WordPress address: Blog filtered by "ICT"')
ON CONFLICT (source_path) DO NOTHING;


COMMIT;

-- 4. Verification (read-only) ------------------------------------------------------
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
