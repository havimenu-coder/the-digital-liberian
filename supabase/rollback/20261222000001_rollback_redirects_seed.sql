-- =============================================================================
-- Rollback: remove ONLY the redirects inserted by supabase/seed/20261222000001_redirects.sql
-- (matched by source path AND target AND the seed's note prefix). Redirects added later
-- in the admin are kept.
-- =============================================================================
BEGIN;
DELETE FROM public.redirects
 WHERE note LIKE 'Old WordPress address: %'
   AND source_path IN ('/contact-us', '/blog1', '/upcoming-events', '/eventz', '/resources',
       '/resources/productivity-tools', '/upskilling-centre', '/lame-resources', '/lame-registration', '/lsa',
       '/responsible-ai-workshop-resourc', '/category/artificial-intelligence', '/category/branding',
       '/category/education', '/category/education/library', '/category/events', '/category/ict',
       '/category/librarian-spotlight', '/category/marketing', '/category/news', '/category/personal-development',
       '/category/personal-development/work-productivity', '/category/research', '/category/uncategorized');
COMMIT;
