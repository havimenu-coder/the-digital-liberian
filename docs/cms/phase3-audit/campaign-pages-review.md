# Old campaign and resource pages: review table

Source: the old WordPress site (slyvester.havischools.com). Each page was dry-run through the admin's Page Importer:
- the old site's menus and forms are removed
- the body text is kept
- images and PDFs are checked with the media service's own rules, with nothing uploaded

**Nothing here is published or redirected without your approval.** "Restore as draft" means the page is imported **unpublished**. A visitor gets "page not found" at that address until you publish it.

## A. Recommended: restore as private drafts (10 pages)

Import file: `import-files/wordpress-10-campaign-pages.xml` (Admin → Page Importer, "Import everything as drafts").

| Original URL | Title and purpose | Content | Images | Downloads | Address after publishing | Recommended action and reason |
|---|---|---|---|---|---|---|
| `/gmlibrary/` | **Locate My Library (LML) Campaign**: getting Nigerian libraries onto Google Maps | 569 words | 3 of 3 | – | `/gmlibrary` (unchanged) | **Restore.** Substantial campaign content; still referenced in search results. |
| `/lome/` | **Library Organisation Made Easy (LOME)**: 3-day international cataloguing workshop (2026) | 441 words | 2 of 2 | – | `/lome` | **Restore.** Recent programme page. |
| `/thedyou/` | **The Digital You Masterclass**: professional branding and visibility (LinkedIn) | 403 words | 3 of 3 | – | `/thedyou` | **Restore.** |
| `/thedyou2/` | **The Digital You – Research Visibility Edition** (Google Scholar, ResearchGate, ORCID) | 407 words | 3 of 3 | – | `/thedyou2` | **Restore.** |
| `/thedyou-resources/` | **The Digital You resources** (presentations) | Download list | 7 of 7 | **7 of 7 PDFs available** | `/thedyou-resources` | **Restore.** All files recoverable; copied to Storage on import. |
| `/visibleorv/` | **Visible or Vanish in the World of Academia**: research publishing masterclass | 667 words | 3 of 3 | – | `/visibleorv` | **Restore.** |
| `/aimreg/` | **Mastering & Monetising AI Tools (M2AIT)**: programme page | 346 words | 11 of 11 | – | `/aimreg` | **Restore.** |
| `/academicworkshop/` | **Responsible Use of AI/Digital Tools for Quality Research**: workshop page | 230 words | **2 of 7** | – | `/academicworkshop` | **Restore, then edit:** 5 pricing images (Basic, Standard, Premium, Freemium, FARQ) are lost and will be hidden; check the pricing text. |
| `/exclusiveaiwebinar/` | **Exclusive AI Webinar Series**: responsible use of AI in research and libraries | 243 words | 2 of 2 | – | `/exclusiveaiwebinar` | **Restore.** |
| `/responsible-ai-resources/` | **Responsible AI resources** (workshop presentations) | Download list | 5 of 5 | **3 of 3 PDFs available** | `/responsible-ai-resources` | **Restore.** The original page's links were broken; the identical files are taken from its duplicate page, where they still exist. |

After import, each page is a **draft** in Admin → Pages & Builder. The "Learn more" button text from the old header may remain at the top of some pages; remove it before publishing.

## B. Undecided: your decision needed (9 pages)

Not imported. Each address returns a genuine 404 until you decide.

| Original URL | Title and purpose | Content | Images | Downloads | Proposed replacement | Recommended action and reason |
|---|---|---|---|---|---|---|
| `/fake-google-my-library-page/` | "Fake Google my Library Page": **actually a copy of the AI Webinar page**, not Locate My Library | 238 words (duplicate) | 2 of 2 | – | `/exclusiveaiwebinar` | **Redirect (301)** to the AI webinar page, which has the same content. |
| `/nasarawa-exclusive-ai-webinar-copy/` | AI webinar page copy for a Nasarawa audience | 238 words (duplicate) | 2 of 2 | – | `/exclusiveaiwebinar` | **Redirect (301)**: same content as the restored webinar page. |
| `/aim-resources/` | AIM 2023 masterclass presentations | Download list | 7 of 7 | **0 of 6 PDFs** (lost) | – | **Return 404**, unless you can supply the 6 presentations. |
| `/lome-resources/` | LOME workshop presentations and brochure (2026) | Download list | 0 of 9 | **0 of 9 PDFs** (lost) | `/lome` | **Redirect to `/lome`**, or restore if you can supply the files. They are recent, so the presenters may have them. |
| `/m2ait-resource/` | M2AIT presentations | Download list | 2 of 7 | **0 of 5 PDFs** (lost) | `/aimreg` | **Redirect to `/aimreg`** (programme page), or restore if the files are supplied. |
| `/m2ait-resources/` | Duplicate "Copy" of M2AIT resources | Download list | 5 of 5 | **0 of 5 PDFs** (lost) | `/aimreg` | **Redirect to `/aimreg`**. |
| `/collections/` | Branded librarian T-shirts and book collection | 231 words | 4 of 4 | – | `/upskilling-library` (books) | **Your call:** restore as a draft if you still sell merchandise; otherwise redirect to the Upskilling Library (books). |
| `/newsletter/` | Newsletter sign-up form only | 3 words | – | – | – | **Return 404:** there is no newsletter on the new site. |
| `/multimedia/` | "Be the first to check out our multimedia content" | 196 words | 2 of 2 | – | `/upskilling-library` or YouTube | **Your call:** redirect to the Upskilling Library, or 404. |

Lost files were checked on the old site and in the Internet Archive; none has a copy.

## C. Related redirect, switched off until its target exists

| Old URL | Target | Status |
|---|---|---|
| `/responsible-ai-workshop-resourc/` | `/responsible-ai-resources` | Seeded **switched off**. Switch it on in Admin → Redirects after `/responsible-ai-resources` is published. |

## D. Owner decisions (23 December 2026)

| Page | Decision | How |
|---|---|---|
| `/fake-google-my-library-page/` | Redirect → `/exclusiveaiwebinar` | `supabase/seed/20261223000002_campaign_redirects.sql`, added **switched off** |
| `/nasarawa-exclusive-ai-webinar-copy/` | Redirect → `/exclusiveaiwebinar` | same file, switched off |
| `/lome-resources/` | Redirect → `/lome` | same file, switched off |
| `/m2ait-resource/`, `/m2ait-resources/` | Redirect → `/aimreg` | same file, switched off |
| `/aim-resources/` | Unavailable (404) until the PDFs are recovered | nothing added |
| `/newsletter/` | 404 | nothing added |
| `/collections/` | Restore as a private draft | `import-files/wordpress-2-more-pages-collections-multimedia.xml` (224 words, 4 of 4 images) |
| `/multimedia/` | Restore as a private draft | same file (189 words, 15 of 15 images) |

The redirects are switched on in Admin → Redirects **only after** their destination page is published, so visitors are never sent to a "not found" page.

The separate seed was tested on a local database copy (6/6 checks):
- it refuses to run before the Stage 1 migration
- it adds 5 redirects, all off and invisible to visitors
- a re-run adds nothing
- the 24 Stage 1 redirects are untouched
- its rollback removes only these five

The two extra pages were dry-run through the importer: content kept, old menu removed, 19 of 19 images recoverable.

