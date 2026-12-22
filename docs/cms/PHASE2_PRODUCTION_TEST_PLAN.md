# Phase 2 – Controlled production test plan

Branch: `cms/phase-2-admin-importer`. Nothing in this plan runs until the site owner approves it.

## Ground rules

- Testing happens on a **Vercel preview deployment** of the branch (its own URL), not on www.thedigital-librarian.com. The live site keeps running the current `main` build throughout.
- The preview uses the same Supabase project, so every test record is clearly marked:
  - titles start with `ZZ TEST Phase 2`
  - slugs start with `zz-test-p2-`
  - the form test uses the name `ZZ TEST Phase 2` and `test@example.com`
- Test articles and pages are created as **drafts** unless a step says to publish one, and a published test item goes back to draft within the same step.
- Every test record is deleted at the end. A read-only check then confirms that no `zz-test-p2` rows remain.
- No existing record is edited, overwritten or deleted. The administrator account is not changed.

## Steps

| # | Area | Action | Expected result |
|---|------|--------|-----------------|
| 0 | Phase 1 check | Sign in at `/admin/login` on the preview. Try the show/hide password icon. | The dashboard opens, and the icon toggles the password between hidden and visible. |
| 1 | Article save | Create the draft `ZZ TEST Phase 2 article` with slug `zz-test-p2-a`. | "Article saved" appears, and `/blog/zz-test-p2-a` is not public (draft). |
| 2 | Slug change | Change the slug to `zz-test-p2-b`, then save. | The same record is updated (no copy, no error), and the old slug no longer resolves. |
| 3 | Duplicate slug | Create a second draft with slug `zz-test-p2-b`. | A clear message says another article already uses this web address. Nothing is saved. |
| 4 | Live without redeploy | Publish the test article, open `/blog/zz-test-p2-b`, then set it back to draft. | The article appears on the next page load and disappears again when set to draft, with no redeploy. |
| 5 | Navigation | Add the menu link `ZZ Test Link` → `/blog`, save it, check the public header, then remove the link and save. | The link appears, then disappears. All other menu items are unchanged, and LAM Resources appears exactly once. |
| 6 | Public form | Submit the contact form as `ZZ TEST Phase 2` / `test@example.com`. | A success message shows, and the submission appears in Admin → Submissions. Then delete it. |
| 7 | Image upload | Upload a small PNG through an image field. Try an SVG as well. | The PNG is stored in the `media` bucket and listed in the Media Library. The SVG is refused with a clear message. Then delete the PNG. |
| 8 | WordPress import | Import the test export file (3 posts, titles `ZZ TEST Phase 2 …`). Use "Import everything as drafts" with "Copy WordPress images" on. | Preview shows each post's status, author, categories, and date. Import progress is shown. Images are copied to `media/wp-media/<yyyy>/<mm>/…` and the article content points to them. One deliberately missing image is listed as "not recovered" and keeps its old address. |
| 9 | Duplicate import | Import the same file again. | All 3 posts are marked Duplicate, and nothing new is saved. Images are reused, not uploaded again. |
| 10 | Clean-up | Delete the 3 test articles and the test Media Library entries. Then run the read-only check. | Zero rows match `zz-test-p2` in any table. |

The test export file in step 8 uses real images from slyvester.havischools.com. Their copies in Storage are real site media, so I suggest keeping them; they will be reused by the real import. Delete them instead if you prefer.

## After the test

- I report the results with screenshots.
- Production deployment (merge to `main`) happens only after separate approval.
- The real WordPress import (your actual export file) is a separate, later step. It runs in "drafts" mode first so the imported articles can be reviewed before publishing.

## Rollback

- **Code:** Vercel "Instant Rollback" to the current production deployment, or revert the merge commit.
- **Data:** only `zz-test-p2` records are created, and they are deleted in step 10. No migration or schema change is part of Phase 2.
