-- =============================================================================
-- The Digital Librarian - Phase 3, Stage 2: editable website content (content blocks)
-- =============================================================================
-- Adds (new objects only; nothing existing is changed):
--   * public.site_content            one row per editable section (e.g. 'contact.hero'):
--                                    a private DRAFT and the PUBLISHED version (JSON).
--   * public.site_content_published  read-only view: published versions only. This is
--                                    the only way visitors can read site content, so
--                                    drafts are never exposed.
--   * public.content_revisions       history: every publish/unpublish/restore keeps the
--                                    previous version, for one-click restore.
-- Security: administrators (cms_private.is_admin()) may read and change the tables;
-- visitors may only SELECT from the view. Transactional and repeatable.
-- Requires the Phase 1 CMS foundation.
-- =============================================================================
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '60s';

DO $$
BEGIN
  IF to_regprocedure('cms_private.is_admin()') IS NULL THEN
    RAISE EXCEPTION 'The Phase 1 CMS foundation migration is required first. Nothing was changed.';
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.site_content (
  key text PRIMARY KEY CHECK (key ~ '^[a-z0-9][a-z0-9_.-]{2,99}$'),
  draft jsonb CHECK (draft IS NULL OR jsonb_typeof(draft) = 'object'),
  published jsonb CHECK (published IS NULL OR jsonb_typeof(published) = 'object'),
  draft_updated_at timestamptz,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.content_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity text NOT NULL CHECK (entity IN ('site_content', 'blog_posts', 'pages')),
  entity_key text NOT NULL,
  action text NOT NULL CHECK (action IN ('publish', 'unpublish', 'restore', 'save_draft')),
  snapshot jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);
CREATE INDEX IF NOT EXISTS content_revisions_entity_idx ON public.content_revisions (entity, entity_key, created_at DESC);

ALTER TABLE public.site_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_revisions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS cms_admin_all ON public.site_content;
DROP POLICY IF EXISTS cms_admin_all ON public.content_revisions;
CREATE POLICY cms_admin_all ON public.site_content FOR ALL TO authenticated
  USING (cms_private.is_admin()) WITH CHECK (cms_private.is_admin());
CREATE POLICY cms_admin_all ON public.content_revisions FOR ALL TO authenticated
  USING (cms_private.is_admin()) WITH CHECK (cms_private.is_admin());

REVOKE ALL ON TABLE public.site_content, public.content_revisions FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.site_content, public.content_revisions TO authenticated;
GRANT ALL ON TABLE public.site_content, public.content_revisions TO service_role;

-- Published versions only. The view runs with its owner's rights (it is the single,
-- deliberate public read path), and exposes no draft column.
CREATE OR REPLACE VIEW public.site_content_published AS
  SELECT key, published, published_at FROM public.site_content WHERE published IS NOT NULL;
REVOKE ALL ON public.site_content_published FROM anon, authenticated;
GRANT SELECT ON public.site_content_published TO anon, authenticated, service_role;

DO $$
BEGIN
  IF has_table_privilege('anon', 'public.site_content', 'SELECT') THEN
    RAISE EXCEPTION 'Self-check failed: visitors must not read site_content directly (drafts)';
  END IF;
  IF NOT has_table_privilege('anon', 'public.site_content_published', 'SELECT') THEN
    RAISE EXCEPTION 'Self-check failed: visitors must be able to read published content';
  END IF;
  IF (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename IN ('site_content', 'content_revisions')) <> 2 THEN
    RAISE EXCEPTION 'Self-check failed: expected exactly 2 admin policies';
  END IF;
END
$$;

INSERT INTO cms_private.applied_migrations (id) VALUES ('20261224000000_site_content') ON CONFLICT (id) DO NOTHING;

COMMIT;

-- Verification (read-only): all rows should say ok = true
SELECT 'migration recorded' AS check_name, EXISTS (SELECT 1 FROM cms_private.applied_migrations WHERE id = '20261224000000_site_content') AS ok
UNION ALL SELECT 'drafts hidden from visitors', NOT has_table_privilege('anon', 'public.site_content', 'SELECT')
UNION ALL SELECT 'history hidden from visitors', NOT has_table_privilege('anon', 'public.content_revisions', 'SELECT')
UNION ALL SELECT 'published view readable by visitors', has_table_privilege('anon', 'public.site_content_published', 'SELECT')
UNION ALL SELECT 'visitors cannot change content', NOT has_table_privilege('anon', 'public.site_content', 'INSERT') AND NOT has_table_privilege('anon', 'public.site_content', 'UPDATE')
UNION ALL SELECT 'public policies: 37 existing + 2 new = 39', (SELECT count(*) FROM pg_policies WHERE schemaname = 'public') = 39;
