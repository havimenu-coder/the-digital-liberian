-- Removes the repeated site name from the search title of /exclusiveaiwebinar.
-- Changes this one field only, and only while it still holds the duplicated text,
-- so it is safe to re-run and never overwrites a later edit made in the admin.
BEGIN;
UPDATE public.pages
   SET seo_title = 'EXCLUSIVE AI WEBINAR - The Digital Librarian'
 WHERE slug = 'exclusiveaiwebinar'
   AND seo_title = 'EXCLUSIVE AI WEBINAR - The Digital Librarian The Digital Librarian';
COMMIT;

-- Verification (read-only): ok should be true
SELECT 'title corrected' AS check_name,
       NOT EXISTS (SELECT 1 FROM public.pages WHERE seo_title LIKE '%The Digital Librarian The Digital Librarian%') AS ok;
