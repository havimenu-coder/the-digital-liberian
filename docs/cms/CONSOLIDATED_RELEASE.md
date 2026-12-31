# Consolidated CMS release (branch `cms/archive-recovery`, not yet released)

## Included
- Website Content: draft, preview, publish, unpublish, history and restore (Contact page; footer logo, follow heading and link columns).
- Header logo and favicon from Settings.
- Bulk publish and unpublish for articles and pages.
- Internet Archive recovery tool and media fallback.
- Search title correction for `/exclusiveaiwebinar`.

## Production steps (Supabase SQL Editor, in this order, before merging)
1. `supabase/migrations/20261224000000_site_content.sql`: every verification row must show `ok = true`.
2. `supabase/migrations/20261225000000_fix_exclusiveaiwebinar_title.sql`: `ok = true`.
3. Merge to `main`, wait for the deployment, then run `node scripts/seo/check-urls.mjs https://www.thedigital-librarian.com --stage after-import`.

## Rollback
- Code: Vercel Instant Rollback to the previous production deployment.
- Database: `supabase/rollback/20261224000000_rollback_site_content.sql` (removes saved website content). The title correction needs no rollback.

## Still open
- Recovery of 12 archive-only articles and 2 resource pages: the Internet Archive is blocking automated requests from the development computer.
- Signed-in admin test of Website Content and bulk publishing on the preview.
- Snapshot-file fallback for website content (needs a storage rule change).
- Roadmap stages 3 to 10 (`PHASE3_PLAN.md`).
