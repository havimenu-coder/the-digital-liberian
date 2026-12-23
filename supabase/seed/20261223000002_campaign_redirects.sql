-- =============================================================================
-- Phase 3, Stage 1 (follow-up): redirects for the owner's decisions on the
-- undecided campaign pages (23 Dec 2026). Separate from the tested Stage 1 apply.
-- =============================================================================
-- All five are added SWITCHED OFF (is_active = false): their destination pages are
-- imported as private drafts. Switch each on in Admin -> Redirects only after its
-- destination page is published, so visitors are never sent to a "not found" page.
--   /fake-google-my-library-page, /nasarawa-exclusive-ai-webinar-copy -> /exclusiveaiwebinar
--   /lome-resources                                                    -> /lome
--   /m2ait-resource, /m2ait-resources                                  -> /aimreg
-- Not redirected (owner decision): /aim-resources (until the PDFs are recovered),
-- /newsletter (404). Collections and Multimedia are restored as private drafts.
--
-- Safe to re-run: existing rows (same old address) are left unchanged.
-- Requires the Stage 1 migration (public.redirects).
-- Undo: supabase/rollback/20261223000002_rollback_campaign_redirects.sql
-- =============================================================================
BEGIN;

DO $$
BEGIN
  IF to_regclass('public.redirects') IS NULL THEN
    RAISE EXCEPTION 'Run the Stage 1 apply script first (redirects table missing). Nothing was changed.';
  END IF;
END
$$;

INSERT INTO public.redirects (source_path, target, status_code, is_active, note) VALUES
  ('/fake-google-my-library-page', '/exclusiveaiwebinar', 301, false, 'Owner decision 23 Dec: copy of the AI webinar page. Switch on after /exclusiveaiwebinar is published.'),
  ('/nasarawa-exclusive-ai-webinar-copy', '/exclusiveaiwebinar', 301, false, 'Owner decision 23 Dec: copy of the AI webinar page. Switch on after /exclusiveaiwebinar is published.'),
  ('/lome-resources', '/lome', 301, false, 'Owner decision 23 Dec: LOME presentations lost. Switch on after /lome is published.'),
  ('/m2ait-resource', '/aimreg', 301, false, 'Owner decision 23 Dec: M2AIT presentations lost. Switch on after /aimreg is published.'),
  ('/m2ait-resources', '/aimreg', 301, false, 'Owner decision 23 Dec: duplicate M2AIT page. Switch on after /aimreg is published.')
ON CONFLICT (source_path) DO NOTHING;

COMMIT;

-- Result (read-only): the five redirects and their state
SELECT source_path, target, status_code, is_active FROM public.redirects
 WHERE note LIKE 'Owner decision 23 Dec:%' ORDER BY source_path;
