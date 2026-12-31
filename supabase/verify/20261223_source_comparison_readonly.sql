-- =============================================================================
-- Read-only comparison: old WordPress site (slyvester.havischools.com) -> CMS drafts
-- =============================================================================
-- SELECT only. Expected values were taken from the old site's public data (via the
-- import file) for the 49 genuine articles and 12 campaign pages. Shows a summary and
-- then ONLY the items that differ (an empty detail list means everything matches).
--   title, slug, original date, author, category: must match exactly
--   text: word count within 2% (the importer only removes scripts, menus and forms)
--   images: count in the text; "old address" = images that could not be recovered
-- =============================================================================
WITH expected(wp_post_id, slug, title, pub_date, author, category, words, images, images_lost) AS (VALUES
('16079','how-can-lis-graduates-prepare-for-corporate-opportunities-beyond-traditional-library-roles','How can LIS Graduates Prepare for Corporate Opportunities Beyond Traditional Library Roles?','2026-06-06','Sylvester','Education',468,1,0),
('15991','librarian-spotlight-africa-lsa-the-journey-so-far-2025','Librarian Spotlight Africa (LSA): The Journey So Far ‘2’','2026-02-27','Sylvester','Librarian Spotlight',1471,1,0),
('15977','seeing-is-no-longer-believing','SEEING IS NO LONGER BELIEVING!','2026-01-28','Sylvester','Artificial Intelligence',363,0,0),
('15970','no-books-librarianship-happened','NO BOOKS WERE SHELVED, BUT LIBRARIANSHIP HAPPENED HERE','2026-01-05','Sylvester','Education',670,0,0),
('15950','africa-has-taken-a-bold-step-launches-the-african-scholarly-referencing-style-asrs','Africa has taken a Bold Step: Launches the African Scholarly Referencing Style (ASRS)','2025-12-08','Sylvester','Education',731,0,0),
('15907','aulnu-workshop-reflections','AULNU WORKSHOP REFLECTIONS: WHAT ONE PARTICIPANT TOOK AWAY','2025-09-25','Sylvester','Artificial Intelligence',159,4,0),
('15677','ifla-election-2025-results-is-out','IFLA Election 2025 Results is out!','2025-05-11','Sylvester','Librarian Spotlight',211,3,0),
('15671','becoming-a-digital-inclusion-advocate-through-the-library-internet-governance-ambassadors-program','Becoming a Digital Inclusion Advocate through the Library Internet Governance Ambassadors Program','2025-05-04','Sylvester','Education',503,1,0),
('15656','fccpc-dragged-meta-to-court-and-won-but-whats-next-recently-the-federal-competition-and-consumer-protection-commission-fc','FCCPC Dragged Meta to Court and Won, but what’s Next?','2025-04-30','Sylvester','ICT',293,0,0),
('15597','this-shouldnt-be-happening-at-the-national-library-of-south-africa','This Shouldn’t be Happening at the National Library of South Africa','2025-04-12','Sylvester','Librarian Spotlight',421,0,0),
('15593','why-professional-email-is-integral-to-institutional-identity','WHY PROFESSIONAL EMAIL IS INTEGRAL TO INSTITUTIONAL IDENTITY?','2025-04-10','Sylvester','Education',1669,0,0),
('15587','i-tested-it-with-a-good-prompt-chatgpt-can-now-turn-your-photo-into-3d-or-cartoon','I tested it! With a Good Prompt ChatGPT can now Turn your Photo into 3D or Cartoon','2025-04-08','Sylvester','Artificial Intelligence',878,1,0),
('15559','fupre-awards-sylvester-ebhonu','FUPRE RECOGNISES SYLVESTER EBHONU’S COMMITMENT TO MENTORSHIP','2025-03-21','Sylvester','Education',455,3,0),
('15545','lessons-from-fupre-career-training','From University to the Workplace: Key Lessons from FUPRE Alumni Career Training','2025-03-13','Sylvester','Artificial Intelligence',749,2,0),
('15492','librarian-spotlight-africa-lsa-the-journey-so-far','Librarian Spotlight Africa (LSA): The Journey So Far','2025-02-01','Sylvester','Librarian Spotlight',1511,1,0),
('14987','bobrisky-be-shaking-tables','Bobrisky be shaking tables','2024-10-24','Sylvester','Education',279,1,1),
('14970','nla-it-section-holds-18th-annual-litt-workshop-conference-at-uniabuja','NLA IT SECTION HOLDS 18TH ANNUAL LITT WORKSHOP/CONFERENCE AT UNIABUJA','2024-10-22','Sylvester','Events',1252,8,0),
('14961','demystifying-open-access','Demystifying Open Access: Join our Free Webinar for International Open Access Week 2024','2024-10-22','Sylvester','Education',387,0,0),
('14950','nla-president-receives-honorary-doctorate-and-humanitarian-recognition','NLA President Receives Honorary Doctorate and Humanitarian Recognition','2024-10-21','Sylvester','Library',152,4,0),
('14943','singing-the-anthem-of-the-nla','Singing the Anthem of the Nigerian Library Association (NLA)','2024-10-20','Sylvester','Education',426,1,0),
('14930','teenagers-stakeholders-commend-convener-mrs-christabel-ebhonu-on-training-initiative','Teenagers, Stakeholders Commend Convener, Mrs Christabel Ebhonu on Training Initiative','2024-08-24','Sylvester','Events',770,4,0),
('14919','lrcn-inducted-69-certified-librarians-at-rivers-state-university','LRCN Inducted 69 Certified Librarians at Rivers State University','2024-08-08','Sylvester','Education',257,4,0),
('14914','detecting-ai-content-may-get-better-with-openais-watermarking-feature','Detecting AI Content may get better with OpenAI’s Watermarking Feature','2024-08-08','Sylvester','Artificial Intelligence',223,1,0),
('14883','lrcn-situation-value-of-librarians','The Value of Librarians: LRCN’s Situation Could be a Call','2024-08-04','Sylvester','Education',1044,1,0),
('14861','are-academic-journals-really-a-lucrative-scam','Are Academic Journals really a Lucrative Scam?','2024-07-23','Sylvester','Education',221,0,0),
('14849','4-reasons-why-were-organizing-library-automation-masterclass','4 Reasons why we’re Organizing Library Automation Masterclass','2024-07-18','Sylvester','Education',522,5,0),
('14807','insights-from-the-recently-released-2023-pla-technology-survey','INSIGHTS FROM THE RECENTLY RELEASED 2023 PLA TECHNOLOGY SURVEY','2024-07-13','Sylvester','Librarian Spotlight',831,1,0),
('14788','new-principles-for-digital-book-management-in-libraries','New Principles for Digital Book Management in Libraries','2024-07-01','Sylvester','Education',644,2,0),
('14529','what-is-the-upskill-connect-village-all-about','What is the Upskill & Connect Village all about?','2024-06-04','Sylvester','Education',627,1,0),
('14252','librarian-spotlight-dr-fatimah','LIBRARIAN SPOTLIGHT: DR. FATIMAH JIBRIL ABDULDAYAN RECOGNIZED AS LIBRARIAN OF THE MONTH FOR MAY','2024-05-26','Sylvester','Events',613,1,0),
('14240','calling-people-a-bot-because-chatgpt','Calling People a Bot because ChatGPT sounds like them (AI-Ese)','2024-05-24','Sylvester','Education',455,2,0),
('14218','bill-gates-serving-up-some-book-recommendations','Bill Gates Serving up some Book Recommendations','2024-05-22','Sylvester','Education',739,1,0),
('14144','recommend-a-free-ai-tool-for-creating-powerpoint-presentations','RECOMMEND A FREE AI TOOL FOR CREATING POWERPOINT PRESENTATIONS','2024-05-17','Sylvester','Branding',267,1,0),
('14036','application-of-ai-in-research-and-library-services','Application of Artificial Intelligence (AI) in Academic Research and Library Services','2024-05-13','Sylvester','Events',523,2,0),
('14000','the-future-of-libraries-depends-on','THE FUTURE OF LIBRARIES DEPENDS GREATLY ON THE CAPACITY OF LIBRARY AND INFORMATION PROFESSIONALS','2024-05-13','Sylvester','Events',568,2,0),
('2163','librarian-spotlight-mr-kepi-madumo-recognized-as-librarian-of-the-month-for-april','LIBRARIAN SPOTLIGHT: MR. KEPI MADUMO RECOGNIZED AS LIBRARIAN OF THE MONTH FOR APRIL','2024-04-21','Sylvester','Uncategorized',534,1,1),
('2103','librarian-spotlight-pst-dominic-omokaro-recognized-as-librarian-of-the-month-formarch','LIBRARIAN SPOTLIGHT: PST. DOMINIC OMOKARO RECOGNIZED AS LIBRARIAN OF THE MONTH FORMARCH','2024-03-22','Sylvester','Uncategorized',674,2,2),
('2096','week-6-of-7-habits-for-year-2024-synergize-stephen-coveys-book-review','WeeK 7 of 7 Habits for Year 2024 – (SYNERGIZE) Stephen Covey’s Book Review','2024-03-08','Sylvester','Personal Development',433,2,2),
('2091','week-6-of-7-habits-for-year-2024-seek-first-to-understand-then-to-be-understood-stephen-coveys-book-review','WeeK 6 of 7 Habits for Year 2024 – (SEEK FIRST TO UNDERSTAND, THEN TO BE UNDERSTOOD) Stephen Covey’s Book Review','2024-03-02','Sylvester','Uncategorized',333,2,2),
('2009','week-5-of-7-habits-for-year-2024-think-win-win-stephen-coveys-book-review','WeeK 5 of 7 Habits for Year 2024 – (THINK WIN-WIN) Stephen Covey’s Book Review','2024-02-23','Sylvester','Uncategorized',551,2,2),
('2004','librarian-spotlight-prof-yetunde-zaid-recognized-as-librarian-of-the-month-for-february','LIBRARIAN SPOTLIGHT: PROF. YETUNDE ZAID RECOGNIZED AS LIBRARIAN OF THE MONTH FOR FEBRUARY','2024-02-22','Sylvester','Librarian Spotlight',461,2,2),
('1974','week-4-of-7-habits-for-year-2024-put-first-things-first-stephen-coveys-book-review','WEEK 4 of 7 Habits for Year 2024 – (PUT FIRST THINGS FIRST) Stephen Covey’s Book Review','2024-02-16','Sylvester','Personal Development',542,2,2),
('1970','week-3-of-7-habits-for-year-2024-begin-with-the-end-in-mind-stephen-coveys-book-review','WEEK 3 of 7 Habits for Year 2024 – (BEGIN WITH THE END IN  MIND) Stephen Covey’s Book Review','2024-02-07','Sylvester','Personal Development',533,2,2),
('1962','week-2-of-7-habits-for-year-2024-be-proactive-stephen-coveys-book-review','WEEK 2 of 7 Habits for Year 2024 – (BE PROACTIVE) Stephen Covey’s Book Review','2024-01-30','Sylvester','Education',563,2,2),
('1951','week-1-7-habits-for-year-2024-an-overview-stephen-coveys-book-review','WEEK 1 of 7 Habits for Year 2024 – (An Overview) Stephen Covey’s Book Review','2024-01-23','Sylvester','Events',940,2,2),
('1920','7-habits-that-will-transform-your-life-in-y2024','7 Habits that will transform your life in Y2024','2024-01-20','Sylvester','Personal Development',153,0,0),
('1439','artificial-intelligence-will-not-be-a-replacement-for-humanity-prof-omaji-vc-adun','ARTIFICIAL INTELLIGENCE  WILL NOT BE A REPLACEMENT FOR HUMANITY – PROF OMAJI, VC ADUN','2023-07-01','Sylvester','Education',527,0,0),
('1891','chatgpt-the-new-love-of-undergraduate-students-healthy-or-unhealthy-relationship','ChatGPT: The New Love of Undergraduate Students – Healthy or Unhealthy Relationship','2023-05-24','Sylvester','Education',972,3,3),
('1902','adun-vc-charges-librarians-in-delta-to-be-unstoppable','ADUN VC CHARGES LIBRARIANS IN DELTA TO BE UNSTOPPABLE','2021-11-05','Sylvester','Events',731,14,4)
),
cms AS (
  SELECT b.wp_post_id::text AS wp_post_id, b.slug, b.title, b.published_at::date::text AS pub_date, b.author_name AS author,
         b.category, b.published,
         coalesce(array_length(regexp_split_to_array(btrim(regexp_replace(regexp_replace(b.content, '<[^>]*>', ' ', 'g'), '\s+', ' ', 'g')), ' '), 1), 0) AS words,
         (SELECT count(*) FROM regexp_matches(b.content, '<img[^>]*src=', 'g')) AS images,
         (SELECT count(*) FROM regexp_matches(b.content, '<img[^>]*src="https?://(www\.)?(thedigital-librarian\.com|slyvester\.havischools\.com)/wp-content/uploads/', 'g')) AS images_old_address
  FROM public.blog_posts b WHERE b.wp_post_id IS NOT NULL
),
diffs AS (
  SELECT e.slug,
    concat_ws('; ',
      CASE WHEN c.slug IS NULL THEN 'MISSING from CMS' END,
      CASE WHEN c.slug IS NOT NULL AND c.title <> e.title THEN 'title differs: ' || c.title END,
      CASE WHEN c.slug IS NOT NULL AND c.slug <> e.slug THEN 'slug differs: ' || c.slug END,
      CASE WHEN c.slug IS NOT NULL AND c.pub_date <> e.pub_date THEN 'date ' || c.pub_date || ' vs ' || e.pub_date END,
      CASE WHEN c.slug IS NOT NULL AND c.author <> e.author THEN 'author ' || c.author || ' vs ' || e.author END,
      CASE WHEN c.slug IS NOT NULL AND c.category <> e.category THEN 'category ' || c.category || ' vs ' || e.category END,
      CASE WHEN c.slug IS NOT NULL AND abs(c.words - e.words) > greatest(3, e.words * 0.02) THEN 'words ' || c.words || ' vs ' || e.words END,
      CASE WHEN c.slug IS NOT NULL AND c.images <> e.images THEN 'images ' || c.images || ' vs ' || e.images END,
      CASE WHEN c.slug IS NOT NULL AND c.images_old_address <> e.images_lost THEN 'unrecovered images ' || c.images_old_address || ' vs expected ' || e.images_lost END,
      CASE WHEN c.published THEN 'PUBLISHED (expected draft)' END
    ) AS difference
  FROM expected e LEFT JOIN cms c ON c.wp_post_id = e.wp_post_id
),
expected_pages(slug, title) AS (VALUES
('lome','Library Organisation Made Easy (LOME)'),
('visibleorv','Visible or Vanish in the World of Academia'),
('thedyou2','The Digital You Masterclass – Research Visibility Edition'),
('thedyou-resources','THEDYOU RESOURCES'),
('thedyou','The Digital You Masterclass'),
('gmlibrary','Locate My Library (LML) Campaign'),
('exclusiveaiwebinar','EXCLUSIVE AI WEBINAR'),
('responsible-ai-resources','Responsible AI Resources'),
('academicworkshop','RESPONSIBLE USE OF AI/DIGITAL TOOLS FOR QUALITY RESEARCH'),
('aimreg','MASTERING & MONETIZING AI TOOLS'),
('multimedia','Multimedia'),
('collections','Collections')
)
SELECT '0. summary' AS section, 'articles: expected / in CMS / matching exactly' AS item,
       (SELECT count(*) FROM expected) || ' / ' || (SELECT count(*) FROM cms) || ' / ' || (SELECT count(*) FROM diffs WHERE difference = '') AS value
UNION ALL SELECT '0. summary', 'CMS articles not in the old-site list (unexpected)',
       coalesce((SELECT string_agg(slug, ', ') FROM cms WHERE wp_post_id NOT IN (SELECT wp_post_id FROM expected)), 'none')
UNION ALL SELECT '0. summary', 'campaign pages: expected / in CMS with same title',
       (SELECT count(*) FROM expected_pages) || ' / ' || (SELECT count(*) FROM expected_pages ep JOIN public.pages p ON p.slug = ep.slug AND p.title = ep.title)
UNION ALL SELECT '0. summary', 'categories in use by imported articles',
       (SELECT string_agg(DISTINCT category, ', ') FROM cms)
UNION ALL SELECT '1. difference', slug, difference FROM diffs WHERE difference <> ''
UNION ALL SELECT '2. page missing or different', ep.slug, coalesce('title in CMS: ' || p.title, 'MISSING from CMS')
  FROM expected_pages ep LEFT JOIN public.pages p ON p.slug = ep.slug WHERE p.slug IS NULL OR p.title <> ep.title
ORDER BY 1, 2;
