# Phase 3 implementation plan (after read-only audit)

**Status:** proposal for owner approval. Nothing has been built.
**Branch:** `cms/phase-3-content` (created from production `main` at `7ebafba`; local only)
**Audit date:** 22 December 2026

**Goal:** the administrator can run the website independently: text, images, links, buttons, SEO, downloads and settings, with drafts, previews, publishing and undo. No Claude Code, GitHub or Vercel is needed for routine updates, and the current design and URLs are preserved.

---

## Part A: Audit findings

### A1. Content still written in code

| Area | Today | Notes |
|---|---|---|
| Homepage | Hero, stats, final call to action and learning section are editable (no drafts). **Quick Explore, What We Do, Behind TheDL, Initiatives teaser and the free-gift block are hardcoded.** | Quick Explore has an unused database field |
| About page | Hardcoded (about 1,200 lines) | Largest single page |
| Founder profile | Hardcoded | Contains a broken Google Scholar link (see A4) |
| Solutions overview | Hardcoded intro and area descriptions | Detail pages already use the `services` table |
| Librarian Spotlight Africa | Programme text hardcoded | Honourees already use the database |
| Upskill & Connect Village | Hardcoded | |
| Event details | Event data from the database; fixed headings and registration copy hardcoded | |
| Upskilling Library | Lists from the database; intro hardcoded | |
| Contact page | Intro, options and subject choices hardcoded | Submissions already go to the database |
| LAM Resources | The list of 10 PDFs is in code (`src/lib/lamResources.ts`); files are in `public/` | Published assignments PDF is the redacted version; the original has never been in the repository or online (verified by file fingerprints) |
| Header | Navigation editable; **logo hardcoded** | `site_settings.logo_url` exists but is unused |
| Footer | Contact details, social links, tagline and copyright editable; **dark logo and columns hardcoded** | |
| Favicon | Fixed files in `index.html` | `favicon_url` setting exists but is unused |

**No drafts anywhere except articles and custom pages.** Saving homepage and settings content goes live immediately, and there is no history.

### A2. Admin features today

| Feature | Status |
|---|---|
| Article categories | Free-text field (no managed list) |
| Tags | Free list per article (no managed list) |
| Authors | Typed into each article (no author records) |
| Media Library search | Yes. No type filter. **No alt text field.** |
| PDF uploads | Allowed by Storage (`application/pdf`); no dedicated UI |
| Page Builder | 19 section types defined; 7 have editors; 12 render publicly |
| Export / backup | Only submissions (CSV) |
| Scheduled publishing | Not supported |
| Revision history | None |

### A3. SEO and URLs: urgent

| Check | Finding |
|---|---|
| **Old WordPress URLs** | The old site's sitemap lists **131 addresses** (66 articles, 52 pages, 13 categories), and search engines still list them. **123 now show "Page Not Found"**; only 8 work. Full list with proposed destinations: `docs/cms/phase3-audit/old-wordpress-urls.csv`. |
| Missing pages return HTTP 200 | Every unknown address returns "200 OK" with a not-found message. Search engines see this as a "soft 404". |
| `robots.txt` | Missing. The address returns the website's HTML page. |
| `sitemap.xml` | Missing. Returns the HTML page. |
| Canonical URLs | None. Domains are fine: `thedigital-librarian.com` redirects to `https://www.thedigital-librarian.com` (308). |
| Page titles and descriptions | One fixed title and description for every page (the LAM page sets its own title). The articles' existing SEO title and description fields are not used. |
| Social sharing (Open Graph) | None. Links shared on WhatsApp, LinkedIn or Facebook show no proper title or image. These services don't run JavaScript, so tags must be in the server's HTML. |
| Structured data | None (no Organisation or Article markup) |
| Google Search Console | No verification found in DNS or in the site's HTML. The owner should check whether a property exists. |
| Google Analytics | Not installed |

### A4. Google reviews: findings

| Check | Finding |
|---|---|
| Active Google Business Profile | **Could not be confirmed.** Public web searches found no Business Profile, rating or review count for "The Digital Librarian" or Sylvester Ebhonu. Google search and Maps pages can't be checked by automated tools. A Snapchat place listing gives Admiralty University of Nigeria, Ibusa, Asaba (Delta) as its address. |
| Place ID | Not available without the profile. The owner can get it from Google's free Place ID Finder, or from the profile's "Ask for reviews" link. |
| Website's review section | **Manually entered, not from Google.** The testimonials come from the `testimonials` table, but the section is headed "Google Reviews & Community Feedback". It also shows a **hardcoded "Google Rating 5.0" and "Verified Community Reviews"** badge. |
| "Add Review" button | **Broken.** It links to `https://g.page/r/review`, a placeholder that lands on Google's homepage. |
| Other broken link | The Google Scholar link (`citations?user=SylvesterEbhonu`) is not a valid Scholar profile ID and leads to a Google sign-in page. |

**Risk:** showing a "Google Rating 5.0" that isn't drawn from Google can mislead visitors and conflicts with Google's attribution rules. Stage 0 removes it.

**Integration options** (no API activated, no billing):

| Option | What it shows | Cost and requirements | Compliance |
|---|---|---|---|
| **1. Verified links (recommended first)** | "Read Google Reviews" and "Leave a Google Review" buttons built from the real Place ID | Free; needs the Place ID | Fully compliant |
| **2. Places API (New), Place Details** | Live rating, review count, and **up to 5** reviews (reviewer name, excerpt, date) | Google Cloud project **with billing enabled**. Third-party guides report about **$25 per 1,000 requests, after about 1,000 free requests a month**, for requests that include reviews. Verify on Google's pricing page before approving. With server-side caching for about an hour, a site this size should stay within the free amount. | Allowed with the required Google attribution. Reviews may only be kept briefly, not stored long-term. The API key stays on the server. |
| **3. Google Business Profile API** | All reviews of the owner's own profile | Free, but needs Google's approval for API access and owner sign-in (OAuth) | Lengthy setup; display terms to be confirmed |

Sources:
- [Wiserreview: Google Maps reviews API, Places vs Business Profile](https://wiserreview.com/blog/google-maps-reviews-api/)
- [Livescraper: Places API limits](https://livescraper.com/blog/google-places-api-limits)
- [Datapika: Google Maps API pricing 2026](https://datapika.com/blog/google-maps-api-pricing)
- Searches: [LinkedIn profile](https://www.linkedin.com/in/thedigitallibr/), [old site author page](https://thedigital-librarian.com/author/admin/), [Snapchat place listing](https://www.snapchat.com/place/thedigitallibrarian/f902408a-32cf-4b22-b6e7-e858019f823b)

### A5. Hosting note

Vercel's free **Hobby** plan is for non-commercial use only. The project's account name (`havimenu-3437`) suggests a personal account. Please check the plan in Vercel; the business use and the new functions may require **Pro**. Nothing here is blocked by the plan's technical limits.

---

## Part B: Design

### B1. One publishing system for everything

A new content model gives every editable item the same workflow:
- **Save draft:** stored privately and never visible to visitors.
- **Preview:** the real page, showing the draft, visible only to a signed-in administrator, with a "Preview, not published" banner.
- **Publish:** the draft becomes the live version. **Unpublish** hides the item where that makes sense (pages, articles, downloads).
- **Revision history:** every publish keeps the previous version. **Restore** copies any earlier version back into the draft for review.
- **Confirmation** before delete, unpublish or restore. Clear success and error messages, as in Phase 2.

**Database (reviewed migration with pre-flight, verify and rollback scripts):**
- **`site_content`:** one row per editable section, for example `home.what_we_do`, `about.story` or `site.header`. It has a private draft, a published version and a status. **Visitors can read published versions only, through a read-only view.**
- **`content_revisions`:** history for site content, articles, pages and downloads.
- **`downloads`:** the LAM Resources and future downloadable files (see B3).
- **`redirects`:** old address → new address (see B4).
- **`authors`** and **`categories`:** managed lists (essential CMS items, Part C).
- **Seed:** today's exact text and images, so the site looks identical on release.

**Changes to existing tables:**
- Articles get a draft copy, so editing a published article no longer changes the live version until you publish.
- `media_items` gets alt text.
- Existing security policies stay unchanged. The one exception is scheduled publishing, which needs the article visibility rule to become "published **and** publish date has passed". That is a security-policy change, made only with your explicit approval.

### B2. Last-known content when the database is unavailable

Three layers, none of which can reveal unpublished content:
1. **Server cache:** the page function (B4) serves recently published pages from Vercel's cache and keeps serving the last good copy if Supabase fails.
2. **Snapshot file:** on every publish, a published-only snapshot file is written to Storage. If the database API fails, the site reads this file.
3. **Built-in defaults:** used only if both of the above fail, and kept identical to the seeded text at release.

Drafts are never cached, snapshotted or bundled; only content visitors are already allowed to read is cached.

### B3. LAM Resources manager

- **Data:** the 10 entries move into `downloads`, with title, description, category or group, order, file address and size, and published status.
- **Addresses:** the 10 existing PDF addresses (`/wp-content/uploads/2024/08/…`) and the `/lam` and `/lame` redirects stay exactly as they are.
- **Admin screen:** add, edit, reorder, group, publish and unpublish. Upload new PDFs to Storage (`media/downloads/…`).
- **Replace a file:**
  - for new uploads, the entry simply points to the new file
  - for the 10 original files in `public/`, a replacement is served by a managed redirect from the old address to the new file, so the old address keeps working without a redeploy
- **Safety:** the unredacted assignments PDF stays off the site. Upload warnings remind the admin that downloads are public.

### B4. SEO and URL function (server side)

A Vercel routing function in front of the site handles, without redeploys:
- **Per-page head tags:** title, description, canonical URL, Open Graph and Twitter tags, and indexing controls (`noindex` per page), inserted into the HTML for every page and article.
- **Structured data:** Organisation (site-wide) and Article (articles).
- **Real "404 Not Found"** status for unknown addresses.
- **Redirects** from the `redirects` table (301), managed in the admin. Seeded from the audit:
  - 10 page equivalents
  - 13 categories → blog filtered by category
  - 50 articles → `/blog/<slug>`, once the real WordPress import has run
  - the 27 theme demo pages stay 404
  - the 23 old campaign pages wait for your decision
- **Generated `sitemap.xml` and `robots.txt`** from published content.
- **Verification and analytics fields** in the admin: Google Search Console verification, and Google Analytics (optional, with a consent notice; see decisions).

---

## Part C: CMS improvements, essential and optional

| Essential (in Phase 3) | Optional (later) |
|---|---|
| Categories and tags management (rename, merge, list) | Page Builder: editors for the 12 section types that lack them, and drag-and-drop ordering |
| Author records (name, role, photo, bio) and an author picker | Bulk actions (publish or delete many items) |
| Media Library: alt text, type filter (image or PDF), PDF uploads, usage warnings | Image cropping and resizing on upload |
| Revision history and restore (articles, pages, site content, downloads) | Activity log across all administrators |
| Scheduled publishing for articles (needs the policy change in B1) | Scheduled publishing for pages and site content |
| One-click export and backup: all content as JSON, articles as CSV | Automatic scheduled backups to external storage |

---

## Part D: Stages, complexity and order

Every stage follows the same pattern:
- local tests
- a word-for-word text comparison and before/after screenshots (desktop, tablet, mobile) for every affected public page
- a preview deployment and a controlled test with `ZZ TEST` records
- a baseline snapshot comparison
- your approval before production

| # | Stage | Complexity | Depends on |
|---|---|---|---|
| **0** | **Quick fixes (small release):** remove the unverified "Google Rating 5.0 / Verified" badge and rename the section to "Testimonials"; hide the broken "Add Review" link until the real one exists; fix the Scholar link (owner to supply it) | Small | Your approval of the wording |
| **1** | **URL rescue:** routing function with real 404s, redirects manager plus seeded redirects, `robots.txt`, `sitemap.xml`, canonical URLs and site-wide default meta tags | Medium–Large | Migration (`redirects`); your decisions on the 23 campaign pages |
| **2** | **Publishing foundation:** `site_content`, revisions, draft/preview/publish/restore screens, last-known-content layers. Pilot: **header, footer, logos, favicon, social links and the Contact page** | Large | Migration; Stage 1's function (for the favicon and logo in page heads) |
| **3** | **Homepage:** all sections, hero images and buttons, moving existing homepage data into the new workflow | Medium | Stage 2 |
| **4** | **About page and founder profile** | Large | Stage 2 |
| **5** | **Solutions overview, Upskilling Library intro, event details** | Medium | Stage 2 |
| **6** | **Librarian Spotlight Africa and Upskill & Connect Village** | Medium | Stage 2 |
| **7** | **LAM Resources manager** (B3) | Medium | Stage 2; Stage 1 (for replacing the original 10 files) |
| **8** | **Per-page SEO editing:** fields on every page and article, social image, `noindex`, structured data, Search Console and Analytics settings | Medium | Stages 1–2 |
| **9** | **Essential CMS improvements** (Part C): categories, tags, authors, alt text, PDFs, revisions for articles, scheduled publishing, export | Large | Stage 2; policy approval for scheduling |
| **10** | **Google reviews:** Option 1 links and settings in the admin; Option 2 only if approved | Small (Option 1); Medium (Option 2) | Owner's Business Profile, Place ID and, for Option 2, billing approval |

**Recommended order:** 0 → 1 → 2 → 3 → 7 → 4 → 5 → 6 → 8 → 9 → 10.
- **Stage 1 comes early** because search rankings from the old addresses are being lost every day.
- **Stage 7 comes earlier than its number** because the LAM manager is self-contained and you asked for it specifically.
- **Stage 10 can be done at any time** once the profile details are available.

---

## Part E: Decisions and information needed

1. **Stage 0 wording:** may I remove the "Google Rating 5.0 / Verified Community Reviews" badge and retitle the section "Testimonials" until a verified Google integration exists?
2. **Google Business Profile:** please sign in at business.google.com and confirm whether a profile exists for The Digital Librarian. If yes, send:
   - its "Ask for reviews" link
   - the Place ID (from Google's Place ID Finder)

   Then choose Option 1 (links only, free) or Option 2 (live reviews; needs a billing account and your approval).
3. **The 23 old campaign and resource pages** (listed in the CSV): redirect each to a current page, or let it return 404?
4. **Google Search Console:** do you have access to a property for the domain? If not, I'll prepare DNS verification steps for whoever manages the domain's DNS.
5. **Google Analytics:** install it (needs a GA4 property and a cookie or consent notice), or not?
6. **Founder's Google Scholar profile address**, to fix the broken link.
7. **Vercel plan:** please confirm Hobby or Pro (see A5).

## Part F: Safeguards (unchanged from Phase 2)

- Work on `cms/phase-3-content`.
- The Phase 2 production release (`7ebafba`) is preserved; Vercel Instant Rollback stays available.
- Every migration has pre-flight, verify and rollback scripts, and is applied only with your approval.
- Existing records, the administrator account and security policies are preserved. Scheduled publishing is the only proposed policy change, and it needs explicit approval.
- Each stage is preview-tested and compared before and after.
- No deployment without your approval.
