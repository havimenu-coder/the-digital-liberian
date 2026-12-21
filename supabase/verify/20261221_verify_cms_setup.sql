-- =============================================================================
-- VERIFY the CMS setup (run after the migration, and again after the seed)
-- =============================================================================
-- Behavioural checks of RLS, grants and storage. Test rows are created inside a
-- transaction that ALWAYS ends in ROLLBACK, so this script leaves no trace.
-- Success: the final NOTICE reads "ALL CMS SETUP CHECKS PASSED".
-- Any failure raises an exception (and everything is rolled back anyway).
-- =============================================================================

BEGIN;

-- Test fixtures (as the table owner): one published and one draft row.
INSERT INTO public.blog_posts (id, title, slug, excerpt, content, category, author_name, published)
VALUES ('00000000-0000-4000-8000-00000000a001', 'verify published', 'zz-verify-published', 'x', 'x', 'x', 'x', true),
       ('00000000-0000-4000-8000-00000000a002', 'verify draft',     'zz-verify-draft',     'x', 'x', 'x', 'x', false);
INSERT INTO public.event_galleries (id, title, event_date, published)
VALUES ('00000000-0000-4000-8000-00000000b001', 'verify hidden gallery', '2026-01-01', false);
INSERT INTO public.event_gallery_photos (gallery_id, image_url) VALUES ('00000000-0000-4000-8000-00000000b001', 'x');
INSERT INTO public.form_submissions (form_type, data) VALUES ('contact', '{"verify": true}');

-- ---------------------------------------------------------------- anonymous visitor
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
DO $$
DECLARE ok boolean;
BEGIN
  IF (SELECT count(*) FROM public.blog_posts WHERE slug LIKE 'zz-verify-%') <> 1 THEN
    RAISE EXCEPTION 'FAIL: visitors must see the published post and NOT the draft';
  END IF;
  IF EXISTS (SELECT 1 FROM public.event_gallery_photos WHERE gallery_id = '00000000-0000-4000-8000-00000000b001') THEN
    RAISE EXCEPTION 'FAIL: photos of an unpublished gallery are visible to visitors';
  END IF;
  ok := false;
  BEGIN
    ok := (SELECT count(*) FROM public.form_submissions) = 0;
  EXCEPTION WHEN insufficient_privilege THEN ok := true;  -- expected: visitors have no read privilege at all
  END;
  IF NOT ok THEN RAISE EXCEPTION 'FAIL: visitors can read form submissions'; END IF;

  INSERT INTO public.form_submissions (form_type, data) VALUES ('contact', '{"name": "verify"}');  -- allowed

  ok := false; BEGIN INSERT INTO public.form_submissions (form_type, data, status) VALUES ('contact', '{}', 'reviewed'); EXCEPTION WHEN others THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'FAIL: visitors can set a submission status'; END IF;
  ok := false; BEGIN INSERT INTO public.form_submissions (form_type, data) VALUES ('not_a_form', '{}'); EXCEPTION WHEN others THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'FAIL: visitors can submit unknown form types'; END IF;
  ok := false; BEGIN INSERT INTO public.form_submissions (form_type, data) VALUES ('contact', jsonb_build_object('x', repeat('a', 40000))); EXCEPTION WHEN others THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'FAIL: oversized submissions are accepted'; END IF;

  ok := false; BEGIN INSERT INTO public.blog_posts (title, slug, excerpt, content, category, author_name) VALUES ('x', 'zz-anon', 'x', 'x', 'x', 'x'); EXCEPTION WHEN others THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'FAIL: visitors can create blog posts'; END IF;
  ok := false; BEGIN PERFORM 1 FROM public.media_items; EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'FAIL: visitors can read the media library table'; END IF;

  BEGIN
    UPDATE public.blog_posts SET title = 'hacked' WHERE slug = 'zz-verify-published';
  EXCEPTION WHEN insufficient_privilege THEN NULL;  -- expected: visitors have no UPDATE privilege
  END;
  IF EXISTS (SELECT 1 FROM public.blog_posts WHERE title = 'hacked') THEN RAISE EXCEPTION 'FAIL: visitors can edit posts'; END IF;
  RAISE NOTICE 'anonymous visitor checks passed';
END
$$;
RESET ROLE;

-- ------------------------------------------------- signed-in user WITHOUT admin role
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"role":"authenticated","app_metadata":{},"user_metadata":{"role":"admin"}}', true);
DO $$
DECLARE ok boolean; n int;
BEGIN
  IF EXISTS (SELECT 1 FROM public.blog_posts WHERE slug = 'zz-verify-draft') THEN
    RAISE EXCEPTION 'FAIL: non-admin users can see drafts (user_metadata must not grant admin)';
  END IF;
  UPDATE public.blog_posts SET title = 'changed' WHERE slug = 'zz-verify-published';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL: non-admin users can edit posts'; END IF;
  ok := false; BEGIN INSERT INTO public.pages (title, slug) VALUES ('x', 'zz-nonadmin'); EXCEPTION WHEN others THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'FAIL: non-admin users can create pages'; END IF;
  ok := false; BEGIN INSERT INTO storage.objects (bucket_id, name) VALUES ('media', 'zz-verify.txt'); EXCEPTION WHEN others THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'FAIL: non-admin users can upload to the media bucket'; END IF;
  RAISE NOTICE 'non-admin user checks passed';
END
$$;
RESET ROLE;

-- ------------------------------------------------------------------- administrator
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"role":"authenticated","app_metadata":{"role":"admin"}}', true);
DO $$
DECLARE n int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.blog_posts WHERE slug = 'zz-verify-draft') THEN RAISE EXCEPTION 'FAIL: admins cannot see drafts'; END IF;
  IF (SELECT count(*) FROM public.form_submissions) < 1 THEN RAISE EXCEPTION 'FAIL: admins cannot read submissions'; END IF;
  INSERT INTO public.pages (title, slug, published) VALUES ('verify page', 'zz-verify-page', false);
  UPDATE public.blog_posts SET published = true WHERE slug = 'zz-verify-draft';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL: admins cannot publish posts'; END IF;
  DELETE FROM public.pages WHERE slug = 'zz-verify-page';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL: admins cannot delete pages'; END IF;
  RAISE NOTICE 'administrator checks passed';
END
$$;
RESET ROLE;

-- ------------------------------------------------------------ structure checks
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
             WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity
               AND c.relname IN ('site_settings','homepage_data','navigation_items','services','resources','ai_tools','blog_posts',
                 'events','event_galleries','event_gallery_photos','initiatives','honorees','team_members','testimonials',
                 'partners','pages','form_submissions','media_items')) THEN
    RAISE EXCEPTION 'FAIL: a CMS table has RLS disabled';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'media' AND public) THEN
    RAISE EXCEPTION 'FAIL: public media bucket missing';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND qual LIKE '%user_metadata%') THEN
    RAISE EXCEPTION 'FAIL: a policy trusts user_metadata';
  END IF;
  RAISE NOTICE 'ALL CMS SETUP CHECKS PASSED';
END
$$;

ROLLBACK;  -- always: removes every test row created above
