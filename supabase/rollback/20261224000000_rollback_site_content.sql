-- Rollback: undo supabase/migrations/20261224000000_site_content.sql.
-- Removes the website-content tables, the public view and all saved content blocks and
-- their history. The website keeps working: every section falls back to its built-in text.
BEGIN;
DROP VIEW IF EXISTS public.site_content_published;
DROP TABLE IF EXISTS public.content_revisions;
DROP TABLE IF EXISTS public.site_content;
DELETE FROM cms_private.applied_migrations WHERE id = '20261224000000_site_content';
COMMIT;
