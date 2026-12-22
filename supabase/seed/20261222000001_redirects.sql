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
BEGIN;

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
