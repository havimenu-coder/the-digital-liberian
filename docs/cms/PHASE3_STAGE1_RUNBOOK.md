# Phase 3, Stage 1: runbook (database, article import, campaign pages)

For the site owner. Do the parts in order and paste each result back before moving on.
- Supabase project: `nhoxhwmvetrtulcambbe` (SQL Editor: Supabase dashboard → SQL Editor → New query).
- Every SQL file is in the project folder `C:\Users\USER\the-digital-liberian\supabase\`.
- Open each file, copy **all** of it into a new SQL Editor query, click **Run**, and paste the result back.

> Safety: Parts 1A, 1E and 4 only read. Part 1C adds a table and three optional settings fields. Part 1D adds 24 redirects. Parts 2 and 3 add **drafts** only. Nothing existing is changed or deleted, and nothing becomes visible to visitors until you publish it.

---

## Part 1: database (about 5 minutes)

### 1A. Baseline snapshot (read-only)
Run `verify/20261222_phase2_snapshot_readonly.sql`.
**Expected:** the same 22 lines as the saved baseline, `docs/cms/testing/phase2-baseline-2026-12-22.csv`, unless content was edited in the admin since. Paste the result.

### 1B. Pre-flight (read-only)
Run `verify/20261222_stage1_preflight_readonly.sql`.
**Expected:** 5 rows, all `ok = true`. **If any row is false, stop and send me the result.**

### 1C. Migration
Run `migrations/20261222000000_seo_redirects.sql`.
**Expected:** "Success. No rows returned".
- If it reports an error, nothing was changed (it runs as one transaction). Send me the message.

### 1D. Seed the 24 redirects
Run `seed/20261222000001_redirects.sql`.
**Expected:** "Success. No rows returned".

### 1E. Verify (read-only)
Run `verify/20261222_verify_stage1.sql`.
**Expected:** 8 rows, all `ok = true`:
- redirects: 24 rows, 23 active
- analytics is OFF
- 37 public policies (35 existing + 2 new)

Paste the result.

**To undo Part 1:** run `rollback/20261222000001_rollback_redirects_seed.sql`, then `rollback/20261222000000_rollback_seo_redirects.sql`. Both were tested on a local copy and restore the previous state exactly.

---

## Part 2: import the 49 articles as drafts (about 10–15 minutes)

Use the **latest preview** (address in my message). The live site doesn't have the new importer yet. Keep the tab open until the import finishes.

1. Open `<preview address>/admin` and sign in.
2. Go to **Blog Importer**. Choose `C:\Users\USER\the-digital-liberian\import-files\wordpress-49-articles.xml` and click **Analyze XML**.
3. **Check the preview list:**
   - 49 posts, none marked Duplicate
   - author "Sylvester"; dates from 2021 to 2026
4. **Set the options exactly like this:**
   - Publication status: **Import everything as drafts**. The text below should say "0 of 49 posts will be visible".
   - **Copy WordPress images into the Media Library:** ticked
   - **Overwrite / Update existing posts if duplicate:** **NOT ticked**. This protects existing articles.
5. Click **Select All (49)**, then **Import 49 Selected Posts**.

**Expected summary:**
- 49 newly added, 0 updated, 0 failed
- **Images:**
  - about 93 linked images copied
  - 10 embedded images uploaded
  - **26 could not be recovered**: the list in `docs/cms/phase3-audit/missing-images.csv`

Screenshot or copy the summary.

If the browser or connection drops partway, run the same import again with the same settings. Articles already imported are recognised as duplicates and skipped, and images already copied are reused.

---

## Part 3: import the 10 recommended campaign pages as drafts (about 5 minutes)

1. Go to **Page Importer** (XML tab). Choose `import-files\wordpress-10-campaign-pages.xml` and click **Analyze XML**.
2. **Set the options:**
   - Publication status: **Import everything as drafts**
   - **Copy WordPress images:** ticked
   - **Overwrite:** NOT ticked
3. Select all 10 and import.

**Expected:**
- 10 created, 0 failed
- about 43 files copied (images and 10 PDFs), 5 images not recovered (the academic workshop's pricing images)

The pages appear in **Pages & Builder** as drafts. Visitors still get "page not found" at their addresses until you publish them.

---

## Part 4: check the result (read-only)

Run `verify/20261223_import_check_readonly.sql`, and run the snapshot from 1A again. Paste both results.

**Expected:**
- 49 imported articles, **0 published**, no duplicates
- *existing articles unchanged = ok* (same fingerprint as before the import)
- 0 embedded images left
- 10 campaign pages as drafts, 0 published
- visitor-visible articles still **2**

---

## Part 5: small admin edits (optional, 2 minutes)

In **Resources & AI Tools**:
- **Tome** (discontinued): add the tag `Discontinued`. It stays on record but is no longer listed. This works once this version is live.
- **IBM Watson Health**:
  - change the name to `Merative (formerly IBM Watson Health)`
  - change the website to `https://www.merative.com/`
  - update the description to mention that IBM sold Watson Health in 2022.

---

## Part 6: Vercel share link (for my checks)

In Vercel, open the latest preview deployment → **Share** → copy the link and send it to me. It expires by itself (about 23 hours) and gives read access only.

I then run the automated checker against the preview, covering:
- all 131 old addresses and the redirects
- real 404s
- sitemap, robots.txt, titles, canonical tags and sharing tags
- LAM PDFs, layouts and draft privacy
