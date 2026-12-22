# Phase 2 release report: admin CMS and WordPress importer

**Status:** ready for owner approval. Not merged and not deployed to production.
**Branch:** `cms/phase-2-admin-importer` (head `03ac3ba`)
**Last preview:** https://the-digital-librarian-8wcw8mtsm-havimenu-3437.vercel.app (Vercel Authentication on)
**Date:** 22 December 2026

## Outcome

An administrator can now manage the website's content from the admin dashboard. Changes appear on the live website at the next page load, with no code change and no redeploy. This was shown end to end on the preview, using the live database:

| Acceptance requirement | Result | Evidence |
|---|---|---|
| Create an article | Passed | Steps 1–3 |
| Upload a WordPress XML file | Passed | Step 8 |
| Import selected articles | Passed | Step 8: 3 imported; repeat imports updated the same 3 |
| Recover and upload images | Passed | Step 8 retest: 2 recovered, byte-identical to the old site; 1 missing image reported |
| Edit and publish content | Passed | Step 4 |
| See published changes without code changes or a redeploy | Passed | Step 4: the article was public 02:27:36–02:28:04 UTC (independent visitor monitor) |

## Controlled test results (preview + live database)

| # | Test | Result |
|---|------|--------|
| 0 | Admin login on the preview; password show/hide | Passed. Login also confirms the preview uses project `nhoxhwmvetrtulcambbe`. |
| 1 | Create a draft article | Passed. Not visible to visitors (checked from outside). |
| 2 | Slug change; duplicate slug | Passed. Renamed in place, with no copy; the duplicate was refused. The first wording was unclear (fixed, see below). |
| 3 | Save confirmation; drafts by default; duplicate message | Passed after fixes. |
| 4 | Brief publish, then unpublish | Passed. Visible for about 30 seconds, then hidden again. |
| 5 | Menu: add, remove, restore | Passed after a fix. The six real menu items match their original fingerprint `9a5a7289` exactly. |
| 6 | Public contact form | Passed. Success message shown; the entry appeared in Submissions. |
| 7 | Image upload; SVG refused | Passed. The stored file is byte-identical to the test PNG. |
| 8 | WordPress import with image recovery | First run: articles passed, images failed (root cause and fix below). Retest passed. |
| 9 | Duplicate import | Passed. 0 new articles; the 2 images were reused, with no new uploads. |
| A/B | Media endpoint health and sign-in check | Passed. Reports `configured: true`, project `nhoxhwmvetrtulcambbe`; returns 401 without an admin sign-in. |
| 10 | Clean-up and baseline comparison | Passed. See below. |

### Imported content check (before clean-up)

- Titles, author (*Sylvester I. Ebhonu*, the display name rather than the login), original dates, categories and WordPress IDs were all preserved.
- A post's second category became a tag; no tags were invented.
- Featured and in-article images were rewritten to Supabase Storage, and the old `srcset` data was removed.
- The unrecoverable image kept its original address and was reported.
- No article shared a slug or WordPress ID. Each recovered image was stored once and listed once in the Media Library.

## Problems found during testing (all fixed and re-tested)

1. **Media import function crashed on Vercel.**
   - *Cause:* an import in `api/import-media.ts` had no `.js` extension. The project uses ES modules, and Vercel compiles each file separately.
   - *Effect:* every image was reported as not recovered.
   - *Fix:* added the extension, plus a regression test that compiles and loads the function the way Vercel does. The test fails on the old code.
2. **Menu order numbers changed.** After a test link was moved to the top and removed, the real items were left stored as 2–7. Items are now numbered by their position, and the menu was restored exactly.
3. **Unclear duplicate-slug message.** Supabase sent no details, so the message read the database's internal rule name. It now says *"another article already uses this web address (slug)"*.
4. **Save confirmation easy to miss.** It now shows at the top right for 7 seconds.
5. **New articles started as published.** New articles, and articles pre-filled from a URL import, now start as drafts.
6. **Menu editor could load the built-in menu after a failed read.** Saving that would have replaced the real menu. The editor now shows an error and disables saving instead.

Two further fixes were made before preview testing, while preparing it:

- Deleting a Media Library item now also deletes the stored file, so its public link stops working.
- Saving the menu writes only the items that changed.

## Clean-up report

Removed through the admin dashboard:

- 4 test articles
- 1 test page (`zz-test-p2-wp-published`)
- the test contact submission
- 4 Media Library entries and their Storage files: `zz-test-p2-upload.png`, `wp-media/2021/05/home12_cube3.png`, `wp-media/2021/05/home12_figure1.png` and `IMG-20261215-WA0101.jpg.jpeg`

**The read-only snapshot after clean-up is identical to the baseline on all 22 lines** (see `docs/cms/testing/phase2-baseline-2026-12-22.csv`):

- 80 content rows in 18 tables, each with an unchanged fingerprint
- 0 test rows remaining
- the media bucket: public, empty, same limits and file types (no SVG)
- 1 administrator account, unchanged
- 35 table policies and 4 Storage policies, unchanged

All 4 deleted files now return "not found" at their public Storage addresses.

## Final checks

| Check | Result |
|---|---|
| Public signup | Disabled (`disable_signup = true`) |
| Drafts visible to visitors | None. Only the 2 original published articles are visible. |
| Visitor access to the Media Library, Storage listing and submissions | Refused or empty |
| LAM Resources (live site) | All 10 PDFs: HTTP 200, `application/pdf`, byte-identical to the release. View 10/10, download 10/10. |
| LAM redirects (live site) | `/lam`, `/lam/`, `/lame`, `/lame/` → `/lam-resources/` (307) |
| LAM in the menu | Appears once under Upskilling Library and opens the correct page (live site and Phase 2 build) |
| Phase 2 code with real data | LAM, menu and 8 pages render the same as the live site. All database reads return HTTP 200 with the expected row counts. |
| Automated tests | 229 / 229 passed (22 files) |
| Type-check | Clean (site and server function) |
| Production build | Succeeds |

## Outstanding items and notes

1. **The `IMG-20261215-WA0101.jpg` photo was deleted during clean-up.** It was not in the baseline. If it is real content, upload it again after release.
2. **The media bucket is public by design.** Any file in it can be opened by anyone who has its exact address, including images in draft articles, for as long as the file exists. Visitors cannot list the files. Deleting a file removes access, which was verified.
   - Do not upload confidential documents, such as the unredacted LAM assignments PDF, to the Media Library.
   - If private files are needed later, they need a separate private bucket (future work).
3. **Imported posts with no WordPress featured image use their first in-article image.** If that image cannot be recovered, the blog card shows a plain grey area.
4. **The real WordPress import has not been run yet**, as instructed. Recommended approach once Phase 2 is live:
   - import with "Import everything as drafts" and image copying on
   - review the drafts
   - publish them from the Blog screen
5. **Pre-existing, unchanged:** a build warning about the main JavaScript file's size, and an unused legacy `updateServices` function.
6. **Housekeeping:** this computer still holds an expired GitHub login for `thisiscoachmide` and a second login, `EMPRESSFOSTER`. Pushes now use `havimenu-coder`.

## Release plan (after owner approval)

1. Merge `cms/phase-2-admin-importer` into `main`. Vercel then deploys production automatically.
   - The branch also carries the two Phase 1 database-script commits (SQL and documentation files only; already applied).
2. **Post-deploy checks:**
   - `https://www.thedigital-librarian.com/api/import-media` shows `configured: true` and project `nhoxhwmvetrtulcambbe`
   - admin login works
   - LAM Resources (10 PDFs and the redirects) works
   - the menu and the main pages load from the database
3. **Rollback, if needed:** use Vercel *Instant Rollback* to the current production deployment (`main` at `17a22e6`). Phase 2 makes no database or schema changes, so no data rollback is needed.
