-- =============================================================================
-- Phase 2 – read-only database snapshot (run BEFORE testing and AFTER clean-up)
-- =============================================================================
-- Changes nothing: SELECT only. Run in the Supabase SQL Editor and save the
-- result. After clean-up, run it again: every "existing" fingerprint must be
-- identical, and every "test_rows" value must be 0.
--
-- Fingerprints are md5 hashes of each table's rows. Test records (anything
-- containing "zz-test-p2" or "ZZ TEST Phase 2") are left out of the "existing"
-- fingerprint, so it also stays identical while tests are in progress.
-- No personal data or credentials are shown.
-- =============================================================================

WITH tables(t) AS (
  SELECT unnest(ARRAY[
    'site_settings', 'homepage_data', 'navigation_items', 'services', 'resources', 'ai_tools',
    'blog_posts', 'events', 'event_galleries', 'event_gallery_photos', 'initiatives', 'honorees',
    'team_members', 'testimonials', 'partners', 'pages', 'form_submissions', 'media_items'])
),
per_table AS (
  SELECT
    t,
    query_to_xml(format($q$
      SELECT
        count(*) FILTER (WHERE NOT is_test)                                   AS existing_rows,
        md5(coalesce(string_agg(row_text, '|' ORDER BY row_text) FILTER (WHERE NOT is_test), '')) AS existing_fingerprint,
        count(*) FILTER (WHERE is_test)                                       AS test_rows,
        count(*) FILTER (WHERE NOT is_test AND published IS TRUE)             AS existing_published
      FROM (
        SELECT
          to_jsonb(x)::text AS row_text,
          (to_jsonb(x)::text ILIKE '%%zz-test-p2%%' OR to_jsonb(x)::text ILIKE '%%ZZ TEST Phase 2%%') AS is_test,
          CASE WHEN to_jsonb(x) ? 'published' THEN (to_jsonb(x)->>'published')::boolean END AS published
        FROM public.%I x
      ) r
    $q$, t), false, true, '') AS x
  FROM tables
)
SELECT
  '1. table' AS section,
  t AS item,
  (xpath('/row/existing_rows/text()', x))[1]::text        AS existing_rows,
  (xpath('/row/existing_published/text()', x))[1]::text   AS existing_published,
  (xpath('/row/existing_fingerprint/text()', x))[1]::text AS existing_fingerprint,
  (xpath('/row/test_rows/text()', x))[1]::text            AS test_rows
FROM per_table

UNION ALL
SELECT
  '2. storage bucket',
  b.id,
  (SELECT count(*) FROM storage.objects o WHERE o.bucket_id = b.id
     AND o.name NOT ILIKE '%zz-test-p2%')::text,
  CASE WHEN b.public THEN 'public' ELSE 'private' END
    || ' | limit ' || coalesce(b.file_size_limit::text, 'none')
    || ' | types ' || coalesce(array_to_string(b.allowed_mime_types, ','), 'any'),
  (SELECT md5(coalesce(string_agg(o.name || ':' || coalesce(o.metadata->>'eTag', ''), '|' ORDER BY o.name), ''))
     FROM storage.objects o WHERE o.bucket_id = b.id AND o.name NOT ILIKE '%zz-test-p2%'),
  (SELECT count(*) FROM storage.objects o WHERE o.bucket_id = b.id AND o.name ILIKE '%zz-test-p2%')::text
FROM storage.buckets b

UNION ALL
SELECT
  '3. media bucket folders',
  coalesce(nullif(split_part(o.name, '/', 1), o.name), '(top level)'),
  count(*)::text, NULL, NULL, NULL
FROM storage.objects o
WHERE o.bucket_id = 'media' AND o.name NOT ILIKE '%zz-test-p2%'
GROUP BY 2

UNION ALL
SELECT
  '4. administrators',
  'accounts with role admin',
  count(*)::text,
  NULL,
  md5(coalesce(string_agg(u.id::text || coalesce(u.raw_app_meta_data::text, ''), '|' ORDER BY u.id), '')),
  NULL
FROM auth.users u
WHERE u.raw_app_meta_data->>'role' = 'admin'

UNION ALL
SELECT
  '5. security policies',
  schemaname,
  count(*)::text,
  NULL,
  md5(string_agg(tablename || '.' || policyname || ':' || cmd || ':' || coalesce(qual, '') || coalesce(with_check, ''), '|'
      ORDER BY tablename, policyname)),
  NULL
FROM pg_policies
WHERE schemaname IN ('public', 'storage')
GROUP BY schemaname

ORDER BY 1, 2;
