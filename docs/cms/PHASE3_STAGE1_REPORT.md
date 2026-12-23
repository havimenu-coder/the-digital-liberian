# Phase 3, Stages 0–1: corrections, URL recovery and SEO foundations

**Branch:** `cms/phase-3-content` (pushed; preview builds only; `main` and production unchanged)
**Preview:** https://the-digital-librarian-o5vqyka4d-havimenu-3437.vercel.app (Vercel Authentication on)
**Status:** built and tested locally against the live data (read-only). Waiting for approvals before any database change, import or deployment.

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
