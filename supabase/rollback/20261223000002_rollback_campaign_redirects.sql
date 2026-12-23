-- Rollback: remove ONLY the five redirects added by
-- supabase/seed/20261223000002_campaign_redirects.sql (matched by address and note).
BEGIN;
DELETE FROM public.redirects
 WHERE note LIKE 'Owner decision 23 Dec:%'
   AND source_path IN ('/fake-google-my-library-page', '/nasarawa-exclusive-ai-webinar-copy',
                       '/lome-resources', '/m2ait-resource', '/m2ait-resources');
COMMIT;
