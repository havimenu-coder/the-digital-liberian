-- =============================================================================
-- Phase 3, Stage 1 - read-only check AFTER importing the WordPress archive
-- =============================================================================
-- SELECT only; changes nothing. Paste the full result back for review.
-- Expected: 49 imported articles, all drafts, no duplicates; the 2 articles that existed
-- before the import unchanged (same fingerprint as the 22 Dec baseline); no embedded
-- (data:) images left; 12 campaign pages imported as drafts; 29 redirects (23 active).
-- =============================================================================

SELECT '1. imported articles' AS check_name,
       count(*) FILTER (WHERE wp_post_id IS NOT NULL)::text AS value,
       CASE WHEN count(*) FILTER (WHERE wp_post_id IS NOT NULL) = 49 THEN 'ok' ELSE 'CHECK (expected 49)' END AS result
FROM public.blog_posts

UNION ALL
SELECT '2. imported articles that are PUBLISHED (must be 0 until you publish)',
       count(*)::text, CASE WHEN count(*) = 0 THEN 'ok' ELSE 'CHECK' END
FROM public.blog_posts WHERE wp_post_id IS NOT NULL AND published

UNION ALL
SELECT '3. duplicate slugs or WordPress ids',
       coalesce((SELECT string_agg(k, ', ') FROM (
         SELECT 'slug ' || slug || ' x' || count(*) AS k FROM public.blog_posts GROUP BY slug HAVING count(*) > 1
         UNION ALL
         SELECT 'wp ' || wp_post_id || ' x' || count(*) FROM public.blog_posts WHERE wp_post_id IS NOT NULL GROUP BY wp_post_id HAVING count(*) > 1) d), 'none'),
       CASE WHEN EXISTS (SELECT 1 FROM public.blog_posts GROUP BY slug HAVING count(*) > 1) THEN 'CHECK' ELSE 'ok' END

UNION ALL
SELECT '4. existing articles unchanged (fingerprint = baseline cca04d39...)',
       (SELECT count(*) || ' rows, ' || left(md5(coalesce(string_agg(t, '|' ORDER BY t), '')), 8)
          FROM (SELECT to_jsonb(b)::text AS t FROM public.blog_posts b WHERE wp_post_id IS NULL) x),
       CASE WHEN (SELECT md5(coalesce(string_agg(t, '|' ORDER BY t), '')) FROM (SELECT to_jsonb(b)::text AS t FROM public.blog_posts b WHERE wp_post_id IS NULL) x)
                 = 'cca04d391c653daad6629486edd53ecf' THEN 'ok' ELSE 'CHECK' END

UNION ALL
SELECT '5. imported articles still using old image addresses (expected: the articles with lost images)',
       count(*)::text || ' articles', 'info'
FROM public.blog_posts WHERE wp_post_id IS NOT NULL AND content ~ '(thedigital-librarian\.com|slyvester\.havischools\.com)/wp-content/uploads/'

UNION ALL
SELECT '6. embedded data: images left in articles (must be 0)',
       count(*)::text, CASE WHEN count(*) = 0 THEN 'ok' ELSE 'CHECK' END
FROM public.blog_posts WHERE content LIKE '%src="data:image/%'

UNION ALL
SELECT '7. largest article text (kB)',
       (max(length(content)) / 1024)::text, CASE WHEN max(length(content)) < 300000 THEN 'ok' ELSE 'CHECK' END
FROM public.blog_posts

UNION ALL
SELECT '8. featured images pointing to Storage / old site / none',
       count(*) FILTER (WHERE featured_image LIKE '%/storage/v1/object/public/media/%') || ' / '
       || count(*) FILTER (WHERE featured_image ~ '/wp-content/uploads/') || ' / '
       || count(*) FILTER (WHERE coalesce(featured_image, '') = ''), 'info'
FROM public.blog_posts WHERE wp_post_id IS NOT NULL

UNION ALL
SELECT '9. Media Library entries (recovered files)', count(*)::text, 'info' FROM public.media_items

UNION ALL
SELECT '10. Storage files under wp-media/ (count, MB)',
       count(*) || ', ' || round(coalesce(sum((metadata->>'size')::bigint), 0) / 1048576.0, 1),
       CASE WHEN count(*) = count(DISTINCT name) THEN 'ok' ELSE 'CHECK' END
FROM storage.objects WHERE bucket_id = 'media' AND name LIKE 'wp-media/%'

UNION ALL
SELECT '11. imported campaign pages drafts / published (expected 12 / 0)',
       count(*) FILTER (WHERE NOT published) || ' / ' || count(*) FILTER (WHERE published),
       CASE WHEN count(*) FILTER (WHERE NOT published) = 12 AND count(*) FILTER (WHERE published) = 0 THEN 'ok' ELSE 'CHECK' END
FROM public.pages WHERE wp_page_id IS NOT NULL

UNION ALL
SELECT '12. articles in total / published (expected 51 / 2)',
       count(*) || ' / ' || count(*) FILTER (WHERE published),
       CASE WHEN count(*) = 51 AND count(*) FILTER (WHERE published) = 2 THEN 'ok' ELSE 'CHECK' END
FROM public.blog_posts

UNION ALL
SELECT '13. duplicate page slugs or WordPress page ids',
       coalesce((SELECT string_agg(k, ', ') FROM (
         SELECT 'slug ' || slug || ' x' || count(*) AS k FROM public.pages GROUP BY slug HAVING count(*) > 1
         UNION ALL
         SELECT 'wp ' || wp_page_id || ' x' || count(*) FROM public.pages WHERE wp_page_id IS NOT NULL GROUP BY wp_page_id HAVING count(*) > 1) d), 'none'),
       CASE WHEN EXISTS (SELECT 1 FROM public.pages GROUP BY slug HAVING count(*) > 1) THEN 'CHECK' ELSE 'ok' END

UNION ALL
SELECT '14. redirects total / active (expected 29 / 23)',
       count(*) || ' / ' || count(*) FILTER (WHERE is_active),
       CASE WHEN count(*) = 29 AND count(*) FILTER (WHERE is_active) = 23 THEN 'ok' ELSE 'CHECK' END
FROM public.redirects

UNION ALL
SELECT '15. security policies public / storage (expected 37 / 4)',
       count(*) FILTER (WHERE schemaname = 'public') || ' / ' || count(*) FILTER (WHERE schemaname = 'storage'),
       CASE WHEN count(*) FILTER (WHERE schemaname = 'public') = 37 AND count(*) FILTER (WHERE schemaname = 'storage') = 4 THEN 'ok' ELSE 'CHECK' END
FROM pg_policies WHERE schemaname IN ('public', 'storage')

UNION ALL
SELECT '16. Storage files in media bucket (all), MB',
       count(*) || ', ' || round(coalesce(sum((metadata->>'size')::bigint), 0) / 1048576.0, 1), 'info'
FROM storage.objects WHERE bucket_id = 'media';
