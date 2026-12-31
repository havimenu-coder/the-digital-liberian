-- SELECT only. Published and draft counts (drafts are visible to administrators only).
SELECT 'articles' AS content, count(*) FILTER (WHERE published) AS published,
       count(*) FILTER (WHERE published IS NOT TRUE) AS drafts, count(*) AS total
  FROM public.blog_posts
UNION ALL
SELECT 'pages', count(*) FILTER (WHERE published), count(*) FILTER (WHERE published IS NOT TRUE), count(*)
  FROM public.pages;
