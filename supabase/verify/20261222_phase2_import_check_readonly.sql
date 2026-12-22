-- =============================================================================
-- Phase 2 – read-only check of the imported test content (run BEFORE clean-up)
-- =============================================================================
-- SELECT only; changes nothing. Shows the Phase 2 test articles, their images,
-- duplicate counts, Media Library entries and Storage files. Paste the result
-- back for review. Contains no personal data (the test submission is counted,
-- not shown).
-- =============================================================================

SELECT '1. article' AS check, b.slug AS item,
  concat_ws(' | ',
    'title=' || b.title,
    'published=' || b.published,
    'author=' || b.author_name,
    'date=' || to_char(b.published_at, 'YYYY-MM-DD'),
    'category=' || b.category,
    'tags=' || coalesce(b.tags::text, '[]'),
    'wp_id=' || coalesce(b.wp_post_id::text, '-'),
    'featured=' || coalesce(nullif(regexp_replace(b.featured_image, '^https://[^/]+', ''), ''), '(none)'),
    'images=' || coalesce((SELECT string_agg(regexp_replace(m[1], '^https://([^/]+).*/([^/]+)$', '\1 .../\2'), ', ')
                             FROM regexp_matches(b.content, '<img[^>]*src="([^"]+)"', 'g') AS m), '(none)'),
    'srcset_left=' || (b.content ~ 'srcset=')
  ) AS detail
FROM public.blog_posts b
WHERE b.slug LIKE 'zz-test-p2%' OR b.title ILIKE '%ZZ TEST Phase 2%'

UNION ALL
SELECT '2. duplicates', 'articles sharing a slug or WordPress id',
  coalesce((SELECT string_agg(k, ', ') FROM (
     SELECT 'slug ' || slug || ' x' || count(*) AS k FROM public.blog_posts GROUP BY slug HAVING count(*) > 1
     UNION ALL
     SELECT 'wp_id ' || wp_post_id || ' x' || count(*) FROM public.blog_posts WHERE wp_post_id IS NOT NULL GROUP BY wp_post_id HAVING count(*) > 1
  ) d), 'none')

UNION ALL
SELECT '3. media library', m.title,
  concat_ws(' | ', m.file_type, m.file_size, regexp_replace(m.file_url, '^https://[^/]+/storage/v1/object/public/', ''))
FROM public.media_items m

UNION ALL
SELECT '4. storage file', o.name,
  concat_ws(' | ', o.metadata->>'mimetype', (o.metadata->>'size') || ' bytes',
    'listed in media library=' || EXISTS (SELECT 1 FROM public.media_items m WHERE m.file_url LIKE '%/' || o.name))
FROM storage.objects o
WHERE o.bucket_id = 'media'

UNION ALL
SELECT '5. other test records', t, n::text
FROM (
  SELECT 'test pages' AS t, count(*) AS n FROM public.pages WHERE slug LIKE 'zz-test-p2%' OR title ILIKE '%ZZ TEST%'
  UNION ALL SELECT 'test form submissions', count(*) FROM public.form_submissions WHERE to_jsonb(form_submissions)::text ILIKE '%ZZ TEST Phase 2%'
  UNION ALL SELECT 'test menu items', count(*) FROM public.navigation_items WHERE label ILIKE '%ZZ%'
) x

ORDER BY 1, 2;
