# Source comparison: old WordPress site → import files → CMS

**Date:** 23 December 2026. **Read-only audit:** nothing was imported, changed or published.

## Sources

| Source | What it holds |
|---|---|
| Old WordPress mirror, slyvester.havischools.com (public data feed, re-read today) | **66 posts, 56 pages, 13 categories**. Unchanged since the import files were made; newest edit June 2026. |
| Original WordPress XML export | **None exists.** None was supplied and none was found on this computer. The import files were generated from the mirror's data feed (`scripts/wordpress/mirror-to-wxr.mjs`). |
| Internet Archive (thedigital-librarian.com, 382 archived pages) | Used to check whether the old live site had content that the mirror lacks |
| CMS | 49 imported article drafts and 12 campaign-page drafts. Compare them with `supabase/verify/20261223_source_comparison_readonly.sql` (read-only; tested). |

## Articles

| | Count |
|---|---|
| Posts on the mirror | 66 |
| WordPress placeholders (theme demos, "Hello world", empty) | 17 (not imported, by design) |
| **Genuine articles on the mirror** | **49** |
| Imported as drafts | **49** (0 failed, 0 duplicates) |
| Genuine articles missing from the CMS that exist on the mirror | **0** |
| **Genuine articles that exist ONLY in the Internet Archive** (not on the mirror, not in the CMS) | **12** (listed below) |

### Articles found only in the Internet Archive

The old live site had them, but the mirror does not: its content types, addresses and search were all checked. They are genuine 2025 articles, mostly Librarian Spotlight Africa honoree stories.

| Original date | Title | Old address |
|---|---|---|
| 2025-03-07 | The Importance of the ABCD Model: Insights from Melba Sitwala | `/the-importance-of-the-abcd-model-insights-from-melba-sitwala-2/` |
| 2025-04-07 | From Church Shelves to Global Stages: Dr. A.J. Alonge Recognised as Librarian of the Month by Librarian Spotli | `/from-church-shelves-to-global-stages-dr-a-j-alonge-recognised-as-librarian-of-the-month-by-librarian-spotlight-africa/` |
| 2025-04-26 | Embrace Digital Transformation to Sustain African Libraries, Alonge Urges | `/embrace-digital-transformation-to-sustain-african-libraries-alonge-urges/` |
| 2025-04-27 | “You Need to Find Your Passion as a Librarian. Libraries Are Not Just About Books” – David Koech (LSA Honouree | `/you-need-to-find-your-passion-as-a-librarian-libraries-are-not-just-about-books-david-koech-lsa-honouree-librarian-of-the-month-april-2025/` |
| 2025-04-28 | Librarian Spotlight Africa : Dr. Ayodele Alonge Recognized as Librarian of the Month of March 2025 | `/librarian-spotlight-africa-dr-ayodele-alonge-recognized-as-librarian-of-the-month-of-march-2025/` |
| 2025-05-02 | 💻📘 Librarian Spotlight Africa – Nominate a Librarian Who Inspires Change | `/%f0%9f%92%bb%f0%9f%93%98-librarian-spotlight-africa-nominate-a-librarian-who-inspires-change/` |
| 2025-07-05 | Honouring Excellence: Celebrating Damilare Oyedele as LSA’s Librarian of the Month – July 2025 | `/15740-2/` |
| 2025-07-27 | 📢 Librarian Spotlight Africa Recognizes Damilare Oyedele — July 2025 Honoree | `/%f0%9f%93%a2-librarian-spotlight-africa-recognizes-damilare-oyedele-july-2025-honoree/` |
| 2025-08-25 | “Librarianship Shouldn’t Be Confined to Books! We Have to Evolve as Librarians” – Maggie Kambai-Librarian Spot | `/librarianship-shouldnt-be-confined-to-books-we-have-to-evolve-as-librarians-maggie-kambai-librarian-spotlight-africa-honoree-august-2025/` |
| 2025-11-04 | LSA Honours Dr. Monica M. Danqua’s Leadership in Digital Literacy and Research Access | `/lsa-honours-dr-monica/` |
| 2025-11-30 | Lighting the Path: How Nazir Muhammad Is Transforming Northern Nigeria’s Library Landscape | `/lighting-the-path-how-nazir-muhammad-is-transforming-northern-nigerias-library-landscape/` |
| 2025-12-21 | Librarian Spotlight Africa Honors Akogun Lanre Adesuiyi: A Year-End Reflection on Leadership, Service, and Imp | `/librarian-spotlight-africa-honors-akogun-lanre-adesuiyi-a-year-end-reflection-on-leadership-service-and-impact-december-2025/` |

Today, their old addresses return a genuine 404. They can be recovered from the archived copies: title, date, text and, where the Archive kept them, images. That would be a separate import of **drafts**, with your approval. Some archived images may be missing.

## Campaign and resource pages

| | Count |
|---|---|
| Pages on the mirror | 56 |
| Imported as drafts (10 recommended + Collections + Multimedia) | **12** |
| Decided not to import (theme demos, duplicates, lost downloads, newsletter) | 44: see `campaign-pages-review.md` and `old-wordpress-urls.csv` |
| **Resource pages found only in the Internet Archive** | **2**: `/thedyou2-resources/` ("The D-You Resources 2", Sept 2025) and `/linkedin-masterclass-resources/` (archived title "THEDYOU RESOURCES", July 2025; possibly an earlier address of `/thedyou-resources/`) |

Other archive-only addresses are not content:
- theme demo portfolio, team and "type" pages
- listing pages (`/2024/page/2`, `/blog-2`, `/home-12-copy-copy`)
- system paths
- `/about-me` (the old About page; the new `/about` replaces it, and a redirect is suggested)

## Categories

- **All 13 old categories are accounted for.** The 12 used by genuine articles are present: as the main category, or kept as a tag when an article had several.
- "Marketing" was used only by theme demo posts.
- All 13 old category addresses redirect to the filtered blog (11) or the blog home (2).

## Old article addresses

| Group | Old address behaviour |
|---|---|
| 49 imported articles | 404 while drafts; **301 to `/blog/<slug>` automatically once published** (tested on production) |
| 17 placeholders | genuine 404 |
| 12 archive-only articles | genuine 404 until recovered and published |

## Differences between source and CMS

The CMS was not readable from here, because the drafts are private. Run `supabase/verify/20261223_source_comparison_readonly.sql` in the SQL Editor (read-only). It checks every imported article against the old site for:
- title, slug, original date, author and category (exact match)
- text (word count within 2%)
- images (count, and how many are still unrecovered)

It also checks the 12 pages. Expected result: **49 / 49 / 49 matching**, no differences, all pages present.

Known, intended differences:
- **Author:** stored as "Sylvester", the original WordPress display name.
- **Removed from the text:** scripts, old menus and forms.
- **Images:** recovered ones point to Supabase Storage. The 26 lost images keep their old addresses.
