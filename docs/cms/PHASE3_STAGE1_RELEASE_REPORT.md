# Phase 3, Stage 1: final release report

**Date:** 23 December 2026
**Branch:** `cms/phase-3-content` (pushed; not merged)
**Production:** unchanged at `7ebafba`
**Database:** Supabase `nhoxhwmvetrtulcambbe`; Stage 1 changes applied by the owner in the SQL Editor
**Status:** all Stage 1 work complete and verified, including the hosted Vercel check. **Code release (merge to `main`) waits for owner approval.**

## 1. Completed

| Item | Result |
|---|---|
| Pre-migration baseline | 22/22 rows identical to the 22 Dec baseline (`testing/stage1-pre-migration-2026-12-23.csv`) |
| Stage 1 migration + 24 redirects (one transaction) | 8/8 verification checks ok. `redirects` table (23 active, 1 off until its page is published); 3 optional settings columns (empty; analytics off) |
| 5 campaign redirects (owner decisions) | Added **switched off**. Switch on in Admin → Redirects after `/exclusiveaiwebinar`, `/lome` and `/aimreg` are published. |
| 49 genuine articles | Imported as **drafts**: 49 added, 0 failed, 0 duplicates. 103 images recovered (93 linked + 10 that were embedded in article text); **26 not recoverable** (`phase3-audit/missing-images.csv`). 17 WordPress placeholders excluded. |
| 12 campaign pages | Imported as **private drafts**: the 10 recommended plus Collections and Multimedia. 60 files recovered (images and 10 PDFs); 5 pricing images not recoverable. |
| Undecided pages | AIM Resources: unavailable until the PDFs are recovered. Newsletter: 404. Nothing deleted. |
| Google Scholar | Still hidden (no verified profile) |

## 2. Verification evidence

### Database (owner-run, read-only; saved in `docs/cms/testing/`)

| Check | Result |
|---|---|
| Imported articles / published | 49 / **0** |
| All articles / published | 51 / **2**. Only the 2 original articles are public. |
| **2 original articles unchanged** | Fingerprint `cca04d39…`, identical to the baseline |
| Duplicates (articles, pages) | none |
| Campaign pages drafts / published | 12 / **0** |
| Embedded images left in articles | 0 (largest article 13 kB, previously 3.5 MB) |
| Redirects total / active | 29 / 23 |
| 14 unrelated tables, administrator account, Storage policies | **Identical** to the baseline |
| site_settings | **Unchanged** apart from the 3 new empty columns (recomputed baseline fingerprint matches) |
| Original 35 public security policies | **Byte-identical**. 2 new policies on `redirects` only (37 total). |
| Storage | 163 files, 47 MB, each stored once |

### Visitor-side checks (anonymous, against the live database)

| Check | Result |
|---|---|
| Visible articles | the 2 originals only. No imported draft is visible by list or direct lookup. |
| Media Library | refuses visitors (401) |
| Redirects | visitors see 23 active; switched-off ones hidden; visitors cannot add (401) |
| Recovered images | served from Storage (200) |

### Site checks (Stage 1 code, live data, local copy of Vercel's routing)

| Check | Result |
|---|---|
| Automated test suite | **280 passed** (27 files); type-check clean; production build succeeds |
| URL and SEO checker (`--stage after-migration --check-drafts`) | **206/206**: 14 fixed pages with unique titles, canonicals and social sharing tags; all 131 old addresses as classified (23 redirects 301, real 404s); **draft privacy 49/49**; admin `noindex`; robots.txt; sitemap |
| Layouts | **42/42**: 14 pages × mobile, tablet and desktop; no overflow or page errors |
| LAM | 10/10 PDFs byte-identical, 10/10 view, 10/10 download, 3 widths; `/lam` and `/lame` redirect |
| Production (still old code) | unaffected: same 2 articles, 10/10 LAM PDFs identical |

### Hosted verification on Vercel (preview `cms/phase-3-content`, via share link)

| Check | Result |
|---|---|
| Page function on Vercel's servers (health: template loaded, Supabase configured) | ok |
| URL and SEO checker (`--stage after-migration --check-drafts`) | **206/206**: identical to the local run. Fixed pages, all 131 old addresses, 23 redirects (301), real 404s, draft privacy 49/49, admin `noindex`, robots.txt, sitemap. |
| LAM | 10/10 PDFs byte-identical; 10/10 view and 10/10 download at 3 widths; `/lam` and `/lame` → `/lam-resources/` (307) |
| Layouts | **42/42**: 14 pages × 390, 820 and 1440 px; no overflow, no page errors |
| CDN caching | Repeat requests served from Vercel's cache (`X-Vercel-Cache: HIT`), so the function does not run |

## 3. Hosting and cost

| Resource | Expected effect |
|---|---|
| **Vercel functions** | `api/page`, `api/sitemap` (new) and `api/import-media` (existing). They run only on cache misses: fixed pages are cached 1 hour, articles and pages 5 minutes, redirects 1 hour. |
| **Vercel CPU** | Each run is 1–3 small indexed reads, mostly waiting on the network: milliseconds of CPU. Thousands of daily visits stay far below Hobby's 4 CPU-hours a month. |
| **Vercel memory** | Default function size; no large libraries bundled. Provisioned memory is used only while a function runs. |
| **Supabase database** | 49 articles + 12 pages (about 0.5 MB of text) |
| **Supabase Storage** | **47 MB** (163 files) |
| **Supabase egress** | Lists now load summaries instead of full text. Without this, it would have been 3.7 MB per home visit after the import. |
| **Background jobs, paid services, paid APIs** | **None added** |
| **Vercel plan** | The Terms of Service limit Hobby to personal or non-commercial use (owner decision; no upgrade made) |

## 4. Outstanding before release

1. **Owner approval** of this report, then merge `cms/phase-3-content` into `main` (Vercel deploys production automatically).
2. **After deployment:** re-run `scripts/seo/check-urls.mjs https://www.thedigital-librarian.com --stage after-migration --check-drafts` and the LAM and layout checks on production.

## 5. After release (owner, at your own pace; nothing is automatic)

- **Review and publish the 49 article drafts.** Notes per article are in `phase3-audit/article-recovery-report.csv`: 11 have a lost featured image, 4 are "Uncategorized", and there are two "Week 6" posts. Each article's old address starts redirecting (301) as soon as it is published.
- **Review and publish the campaign-page drafts.** Remove the leftover "Learn more" text where present.
- **Switch on the 6 inactive redirects** once their destination pages are published.
- **Admin tidy-ups:**
  - tag Tome "Discontinued"
  - rename IBM Watson Health to Merative
  - choose images for the 2 original articles (their image files were never uploaded)

## 6. Rollback

| Layer | How |
|---|---|
| **Code** | Nothing deployed yet. After release, Vercel Instant Rollback to `7ebafba`. |
| **Database: campaign redirects** | `rollback/20261223000002_rollback_campaign_redirects.sql` |
| **Database: Stage 1** | `rollback/20261222000001_rollback_redirects_seed.sql`, then `rollback/20261222000000_rollback_seo_redirects.sql` |
| **Imported drafts** | Can be deleted in the admin. They are invisible to visitors either way. |

All rollbacks were tested on a local database copy.

## 7. Production release (23 December 2026)

| Item | Value |
|---|---|
| Live URL | https://www.thedigital-librarian.com |
| Pull request | #4 "Phase 3 Stages 0–1: URL recovery, SEO foundations and importer fixes" (merged) |
| Production commit | `e604579` (Vercel deployment `8792563120`) |
| Previous production (rollback) | `7ebafba`, deployment `8762360785` (Vercel Instant Rollback) |
| Pre-release | 280 tests passed; build OK |

| Production check | Result |
|---|---|
| Page function health (template, Supabase) | ok |
| URL and SEO checker (`--stage after-migration --check-drafts`) | **206/206**; 0 server errors |
| LAM | 10/10 PDFs byte-identical; 10/10 view, 10/10 download at 3 widths; `/lam` and `/lame` → `/lam-resources/` (307); menu link works |
| Layouts | **42/42** (14 pages × 3 widths) |
| Drafts | visitors see only the 2 original articles; 0 imported articles and 0 pages visible |
| Redirects | 23 active; the 6 switched-off redirects are not visible |
| CDN caching | repeat page requests `X-Vercel-Cache: HIT` (no function run) |
| Public signup | still disabled |
| Paid services and background jobs | none added |

Vercel usage figures (CPU, memory, invocations) are not readable from this computer (no Vercel API access). The owner can compare them in Vercel → Usage over the coming days.

