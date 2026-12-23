# Phase 3, Stages 0–1: corrections, URL recovery and SEO foundations

**Branch:** `cms/phase-3-content` (pushed; preview builds only; `main` and production unchanged)
**Preview (latest):** https://the-digital-librarian-m9xycb6ov-havimenu-3437.vercel.app (Vercel Authentication on)
**Status:** built and tested locally against the live data (read-only). Waiting for approvals before any database change, import or deployment.

---

## Update 23 December: import preparation, links, efficiency

**Ready for you to run:** [`PHASE3_STAGE1_RUNBOOK.md`](PHASE3_STAGE1_RUNBOOK.md)
1. the 4 SQL steps
2. the 49-article import as drafts
3. the 10 campaign pages as drafts
4. a read-only check
5. two small admin edits
6. a Vercel share link for the final checks

| Prepared | Result |
|---|---|
| Article import file | `import-files/wordpress-49-articles.xml` (local, not in GitHub). 49 genuine articles; 17 placeholders excluded. |
| Article review list | [`phase3-audit/article-recovery-report.csv`](phase3-audit/article-recovery-report.csv). 25 of the 49 have notes. **Check before publishing:** 13 have one or more lost images (11 of them the featured image), 4 are "Uncategorized", 3 are under 200 words, and there are two "Week 6" posts in WordPress. Informational only: 15 titles in capitals, as in WordPress. |
| Missing images | [`phase3-audit/missing-images.csv`](phase3-audit/missing-images.csv). **26 article images** and 5 campaign-page images; none exists on the old site or in the Internet Archive. |
| Campaign pages | [`phase3-audit/campaign-pages-review.md`](phase3-audit/campaign-pages-review.md): **10 recommended to restore as drafts** (import file `import-files/wordpress-10-campaign-pages.xml`) and **9 for your decision**. `/fake-google-my-library-page/` turned out to be a copy of the AI webinar page and was moved to the decision list. |
| Post-import check | `supabase/verify/20261223_import_check_readonly.sql`. Proves 49 drafts, no duplicates, and the 2 existing articles unchanged (same fingerprint as the baseline). Tested on a local database copy. |

**Importer bugs found by the dry runs, fixed and tested:**
- **Lost page text:** page-builder (Elementor) pages lost their entire body text on import; the importer only kept a hero and a button.
- **Old site menu:** the old site's menus, social icons and forms were copied into page content.
- **Malformed links:** a single malformed link aborted a whole page import.
- **Embedded images:** one article held 10 images inside its text (3.4 MB). They are now uploaded as normal files on import.

### Broken links

| Link | Outcome |
|---|---|
| YouTube (`@didigitallibrarian8254`, 404) | **Replaced** with `@thedigitallibr`, whose channel title is "The Digital Librarian". The footer already used it. |
| Founder's Google Scholar profile | **Not found** by web search. Kept hidden until you supply the address. |
| Tome (AI tools) | Discontinued, with no genuine replacement. Tools tagged **"Discontinued"** in the admin are now kept on record but not listed. |
| IBM Watson Health (AI tools) | IBM sold it in 2022; it is now **Merative** (merative.com, live). Update the entry in the admin (runbook Part 5). |
| Two existing articles' images | `/images/blog-ai-librarians.jpg` and `/images/blog-research-tools.jpg` were never uploaded; the cards show the grey placeholder. Choose images in the admin. |
| Article dates | They showed raw database timestamps (e.g. "2024-09-10T00:00:00+00:00"). They now show "10 Sep 2024". |

### Hosting efficiency review

| Resource | Finding |
|---|---|
| **Database traffic per visit** | The home page, blog list and related articles downloaded every article's full text. After the import that would be **3.7 MB per home visit** (0.3 MB even without the embedded-image article). Lists now fetch summaries only, and an article page fetches only its own text. |
| **Function runs** | Page requests use 1–3 small reads by primary key or unique index. Responses are cached on Vercel's CDN, so a cached response runs nothing: 1 hour for fixed pages, 5 minutes for articles, events and pages, 1 hour for redirects. There are no background jobs or scheduled tasks. |
| **CPU and memory** | The function mostly waits on 1–3 database reads, so it uses only milliseconds of CPU per run, well within Hobby's 4 CPU-hours a month. No large libraries are bundled. |
| **Storage** | About **38 MB** after the imports (12.9 MB of article images and 24.8 MB of campaign-page images and PDFs). Each file is stored once; duplicate uploads are reused. |
| **Paid services** | None added. Google Places and paid Google APIs are not used. |

### Latest test results (23 December)

| Test | Result |
|---|---|
| Automated test suite | **280 passed** (27 files); type-check clean; production build succeeds |
| URL and SEO checker on the latest code with the live data (local copy of Vercel's routing) | **206/206 passed**, covering:<br>• 14 fixed pages with unique titles, canonical tags and **social sharing tags**<br>• all 131 old addresses<br>• real 404s and admin `noindex`<br>• robots.txt and the sitemap<br>• LAM PDFs<br>• **draft privacy for all 49 article addresses** |
| Layouts | **42/42**: 14 pages × mobile 390 px, tablet 820 px and desktop 1440 px. No horizontal overflow and no page errors. |
| LAM | 10/10 PDFs view and download, at all three widths; `/lam` and `/lame` redirect |

**Not yet tested:** the checker on Vercel's own servers, which needs the share link.

---

## Stage 0: immediate corrections (done)

| Change | Detail |
|---|---|
| Unverified Google rating removed | The hardcoded "Google Rating 5.0 / Verified Community Reviews" badge is gone. It was not drawn from Google. |
| Section renamed | "Google Reviews & Community Feedback" → **"Testimonials"**. The genuine testimonials (managed in Admin → Testimonials), the carousel and the design are unchanged. |
| Placeholder review link hidden | "Add Review" (`https://g.page/r/review`, which led to Google's home page) was removed until a verified link exists. |
| Broken Scholar link hidden | Both Google Scholar profile links (`citations?user=SylvesterEbhonu`, not a valid profile ID) are hidden behind one setting (`GOOGLE_SCHOLAR_PROFILE_URL` in `AboutPage.tsx`). They reappear when the correct address is set. |
| Regression test | `stage0Corrections.test.tsx`. It fails on the old version. |

Other external links found to be broken (reported, not changed):

| Link | Where | Problem |
|---|---|---|
| `youtube.com/@didigitallibrarian8254` | About page, "Connect" section | Returns 404. The site's channel `@thedigitallibr` works. |
| `tome.app` | AI tools directory | Service closed (404); editable in Admin → Resources & AI Tools |
| `ibm.com/watson-health` | AI tools directory | Page retired by IBM; editable in the admin |
| Google Scholar "View Publication" | About page | Points to the Google Scholar home page, not a specific publication |

Facebook, LinkedIn, WhatsApp, ResearchGate, Mendeley and similar sites block automated checks. They returned 400, 403 or 999 to the checker, which does not mean they are broken.

---

## Stage 1: WordPress URL recovery

### Sources investigated

| Source | Result |
|---|---|
| Old WordPress site (slyvester.havischools.com) public REST API | **Complete:** all 66 posts and 56 pages, with content, dates, categories, tags, featured images and the original *All in One SEO* titles and descriptions |
| Local WordPress export (XML) files | None found on this computer |
| Internet Archive (Wayback Machine) | No copies of the 28 missing resource PDFs or the 26 missing article images |

### All 131 old addresses, categorised

Full list: [`phase3-audit/old-wordpress-urls.csv`](phase3-audit/old-wordpress-urls.csv), with category, destination and reason per address.

| Category | Count | What happens |
|---|---|---|
| **Working** | 8 | Home, about, blog, contact, services, LAM Resources, and the `/lam` and `/lame` redirects |
| **Recoverable content** | 60 | **49 genuine articles** (import, then 301 from `/<slug>/` to `/blog/<slug>`) and **11 campaign/resource pages** (restore at the same address) |
| **Requires redirect** | 24 | 10 pages → equivalent new page (301); 13 categories → `/blog?category=…` (301); 1 duplicate page (off until its target is restored) |
| **Obsolete** | 31 | Genuine 404: 17 WordPress placeholder posts (theme demos with identical text, "Hello world", one empty post) and 14 theme, empty or sample pages |
| **Requires manual review** | 8 | Owner decision needed (see below) |

### The 66 original articles

- **49 genuine articles** are ready to import. A dry run through the real importer (no database) found:
  - 0 duplicate slugs, and no scripts or styles left after cleaning
  - dates preserved (Nov 2021 – Jun 2026)
  - author "Sylvester" (the original WordPress display name)
  - 12 categories, with further categories kept as tags
  - **all 49 keep their original SEO title and description**
  - 48 have a featured image
- **Images:** 119 distinct images. 93 are recoverable (12.9 MB) and will be copied to Supabase Storage.
  - 26 are lost everywhere, mostly the January 2024 "7 Habits" series. They keep their old address, are listed as missing, and now hide themselves on the article page instead of showing a broken-image icon.
- **One 2021 article** ("ADUN VC charges librarians…") had 10 images embedded inside its text (3.5 MB). The importer now uploads embedded images as normal files.
- **17 placeholders** are excluded: theme demo posts, "Hello world" and an empty "event" post.

Export file builder: `scripts/wordpress/mirror-to-wxr.mjs`. It is read-only and produces a standard WordPress export file for the existing importer, so duplicate protection, drafts and image recovery all apply.

### The 23 campaign and resource pages, individually

| Old address | Recommendation | Reason |
|---|---|---|
| `/gmlibrary/` | **Restore** at the same address | Locate My Library campaign (609 words) |
| `/fake-google-my-library-page/` | **Restore** | Part of the same campaign |
| `/lome/` | **Restore** | LOME workshop (2026) |
| `/thedyou/`, `/thedyou2/` | **Restore** | The Digital You masterclass pages |
| `/thedyou-resources/` | **Restore** | 7 of 7 PDFs still available; copied to Storage |
| `/visibleorv/` | **Restore** | Visible or Vanish in Academia |
| `/aimreg/`, `/academicworkshop/`, `/exclusiveaiwebinar/` | **Restore** | Programme and workshop pages |
| `/responsible-ai-resources/` | **Restore** | 3 of 3 PDFs available (under the copy page's file names) |
| `/responsible-ai-workshop-resourc/` | Redirect → `/responsible-ai-resources` | Duplicate "copy"; redirect switched on once the target is restored |
| `/lame-resources/`, `/lame-registration/` | Redirect → `/lam-resources` | Same programme; registration closed |
| `/resources/productivity-tools/` | Redirect → `/upskilling-library#ai-tools` | Replaced by the AI Productivity Tools Directory |
| `/nasarawa-exclusive-ai-webinar-copy/` | **Your decision** | Restore, or redirect to `/exclusiveaiwebinar` |
| `/aim-resources/` | **Your decision** | 6 presentation PDFs lost; restore only if you supply the files |
| `/lome-resources/` | **Your decision** | 9 PDFs lost |
| `/m2ait-resource/`, `/m2ait-resources/` | **Your decision** | 5 PDFs lost; duplicate pages |
| `/collections/` | **Your decision** | Merchandise/book page; no equivalent today |
| `/newsletter/` | **Your decision** | Sign-up form only; no newsletter on the new site |
| `/multimedia/` | **Your decision** | Old menu-style page |

Nothing is redirected to the home page, and unrelated addresses are never redirected.

---

## Stage 1: SEO foundations (built)

| Item | Implementation |
|---|---|
| **Real 404s** | Unknown addresses now return HTTP **404** with `noindex`; previously they returned 200 (a "soft 404"). |
| **Redirects** | New `redirects` table, managed in **Admin → Redirects** (add, edit, switch off, delete, test). Old article addresses redirect automatically once the article is published. |
| **Unique titles and descriptions** | Every fixed page has its own title, description and canonical URL. Articles, events, solutions and custom pages use their own SEO fields, including the recovered WordPress ones. |
| **Canonical URLs** | `https://www.thedigital-librarian.com/…`, without trailing slashes; `/services` points to `/solutions` |
| **Sharing tags** | Open Graph and Twitter tags in the server's HTML, so WhatsApp, LinkedIn and Facebook previews work |
| **Structured data** | Organisation (home page), Article (each article) |
| **robots.txt** | Allows the site; excludes `/admin` and `/api/`; points to the sitemap |
| **sitemap.xml** | Generated automatically from published content only; drafts and `zz-test` content excluded |
| **Indexing controls** | Admin pages: `noindex` (header and tag). 404 pages: `noindex`. Previews: Vercel adds `noindex` automatically. |
| **Search Console** | Verification code field in Admin → Settings (inserted on the home page) |
| **Google Analytics** | GA4 measurement ID field in Settings. **Stored only: no tracking code is added.** Activation needs your approval and a visitor consent notice. |
| **Outage behaviour** | If Supabase is unreachable, pages are still served (never a false 404). Vercel's CDN keeps the last good copy (`stale-if-error`). |

How it works: `api/page.ts` handles every page address after Vercel's static files. It reads only published content with the public key and escapes every value it inserts. On Vercel, the app page is stored as `_app.html`, so the home page is handled by the function too. Local development is unchanged.

---

## Test results

| Test | Result |
|---|---|
| Automated test suite | **270 passed** (25 files); type-check clean; production build succeeds |
| Database migration, seed, verify and rollback on a local PostgreSQL copy | **26/26 passed**: repeatable; visitors read active redirects only; non-admins refused; unsafe targets, bad formats and duplicates rejected; 80 existing rows untouched; policies 35 → 37 (2 new only); both rollbacks restore the previous state exactly |
| Vercel module loading (functions compiled and loaded as on Vercel) | **11/11 passed**, including the page function end-to-end (200, 301, 404, HEAD, health) |
| URL checker against the Stage 1 build with the **live data** (local Vercel emulator) | **157/157 passed**: 14 fixed pages with unique titles and canonicals; all 131 old addresses as expected for this stage; real 404s; admin `noindex`; robots and sitemap valid; LAM PDFs |
| Browser checks (local emulator) | LAM page at 3 widths, 10/10 view, 10/10 download; 8 main pages render; database reads 200; Testimonials section visually unchanged apart from the badge |

Checker for any deployment: `node scripts/seo/check-urls.mjs <url> --stage before-migration|after-migration|after-import`.

---

## Not yet done (needs approval or input)

1. **Database migration and seed** (`supabase/migrations/20261222000000_seo_redirects.sql`, `supabase/seed/20261222000001_redirects.sql`), applied in the SQL Editor in this order:
   - read-only pre-flight
   - migration
   - seed
   - verify script

   It adds the `redirects` table and three optional settings columns. Existing data and policies are unchanged.
2. **Preview test on Vercel itself.** The preview is protected. A Vercel share link lets the checker confirm the function and its page template work on Vercel's servers. This must pass before production.
3. **Article import** (writes to the live database): the 49 articles, first as **drafts** for review, then published. Their old addresses start redirecting once they are published.
4. **Campaign pages:** approve the 11 restorations and decide the 8 manual-review pages.
5. **Production deployment:** only after your review of the preview results.

---

## Google Business Profile, Search Console, Analytics and hosting

**Google Business Profile.** No public profile was found by search. Google Search and Maps can't be checked by automated tools.

To find out whether one already exists, without creating a new one:

1. **Find it**
   - Sign in to the Google account that manages the business and open https://business.google.com. Any profile you manage is listed there.
   - If none is listed, search Google Maps for "The Digital Librarian" and "Sylvester Ebhonu". A listing you don't manage will show **"Own this business?"**, which you can claim.
   - Do not create a new profile until this is settled.
2. **Get the review link:** in the profile, choose **Ask for reviews** and copy the short link (`https://g.page/r/…/review`).
3. **Get the Place ID:** use Google's free Place ID Finder (no account or billing needed): https://developers.google.com/maps/documentation/places/web-service/place-id. It gives an ID starting with `ChIJ…`.
4. **Direct links** built from the Place ID:
   - Read reviews: `https://search.google.com/local/reviews?placeid=<PLACE_ID>`
   - Leave a review: `https://search.google.com/local/writereview?placeid=<PLACE_ID>`

**Google Search Console.** No verification record was found in the domain's DNS or the site's HTML.

1. Open https://search.google.com/search-console and add a **Domain** property for `thedigital-librarian.com`.
2. Add the TXT record it shows at the domain's DNS provider, then click Verify.
   - Alternative: choose a **URL-prefix** property with the **HTML tag** method, and paste the code into Admin → Settings once Stage 1 is live.
3. After verifying, submit `https://www.thedigital-librarian.com/sitemap.xml`.
4. Use URL Inspection on a few old article addresses after the import.

**Vercel plan and cost** (from Vercel's official pages):
- **Terms:** the Terms of Service, section 4, say *"You shall only use the Services under a Hobby plan for your personal or non-commercial use."*
- **Pro:** costs **$20 per month** per developer seat.
- **Usage:** Stage 1 stays well within Hobby's included usage (1,000,000 function calls and 4 CPU-hours a month). Pages are cached on Vercel's CDN, and a cached response does not run the function.
- **If Hobby is exceeded:** the project is paused, and visitors see a 503 error.
- **No paid service was activated.** Whether to move to Pro for commercial use is your decision.

**This computer's clock** is about 11 hours behind (it showed 05:37 UTC when Google's servers showed 16:38 UTC). Node.js refused Supabase's newly renewed certificate as "not yet valid". This affects local tools only, not the website. Please correct the PC's date, time and time zone.
