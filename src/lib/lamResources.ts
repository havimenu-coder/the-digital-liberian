/**
 * Library Automation Masterclass (LAM) downloadable resources.
 *
 * The PDFs live in public/wp-content/uploads/2024/08/ so that they are served at
 * exactly the URLs used on the old WordPress site
 * (https://thedigital-librarian.com/wp-content/uploads/2024/08/<file>), keeping
 * every previously shared link working without redirects.
 *
 * Presenters were confirmed from each document's cover page; page counts and file
 * sizes were read from the files themselves (10 documents, 129 pages in total).
 * Keep `pages` and `sizeBytes` in step with the files: src/lib/lamResources.test.ts checks them.
 */
export const LAM_UPLOADS_PATH = '/wp-content/uploads/2024/08/';

export type LamCategory = 'training' | 'assignments' | 'brochure';

export interface LamResource {
  id: string;
  title: string;
  presenter?: string;
  presenterRole?: string;
  category: LamCategory;
  /** Original file name (and URL segment) from the old website. */
  file: string;
  pages: number;
  sizeBytes: number;
  /** Optional short notice shown on the card (e.g. redaction). */
  note?: string;
}

export const LAM_CATEGORIES: { id: LamCategory; title: string; description: string }[] = [
  {
    id: 'training',
    title: 'Training and presentation materials',
    description: 'Slides and case studies presented by the LAM facilitators, covering proprietary and open-source library management systems, ILS selection and library automation careers.'
  },
  {
    id: 'assignments',
    title: 'Practical assignments',
    description: 'Hands-on tasks and demo system access details for practising with ActiveShelf and Koha.'
  },
  {
    id: 'brochure',
    title: 'Programme brochure',
    description: 'The LAM programme brochure with the masterclass schedule and programme information.'
  }
];

export const LAM_RESOURCES: LamResource[] = [
  {
    id: 'lam-1a',
    title: 'Mastering Proprietary LMS – ActiveShelf Case Study',
    presenter: 'Christian Ogbejie',
    presenterRole: 'Libtech',
    category: 'training',
    file: '1a.-Mastering-Proprietary-LMS-Case-Study-ActiveShelf-Libtech.pdf',
    pages: 10,
    sizeBytes: 433613
  },
  {
    id: 'lam-1b',
    title: 'Library Automation Masterclass – Backend Operations with ActiveShelf',
    presenter: 'Christian Ogbejie',
    presenterRole: 'Libtech',
    category: 'training',
    file: '1b.-Library-Automation-Masterclass-Backend-operations-with-ActiveShelfe-Libtech.pdf',
    pages: 22,
    sizeBytes: 422258
  },
  {
    id: 'lam-1c',
    title: 'Key Considerations for Selecting an ILS for Library Automation',
    presenter: 'Christian Ogbejie',
    presenterRole: 'Libtech',
    category: 'training',
    file: '1c.-Key-Considerations-for-Selecting-an-ILS-for-Library-Automation-LAM-Libtech.pdf',
    pages: 9,
    sizeBytes: 385193
  },
  {
    id: 'lam-2',
    title: 'Mastering Open-Source LMS – Koha Case Study',
    presenter: 'Jeremiah Emeka Ugwulebo',
    presenterRole: 'Head of Medical Library, University of Port Harcourt',
    category: 'training',
    file: '2.-Mastering-Opensource-LMS-Case-Study-Koha-Jeremiah-Ugwulebo.pdf',
    pages: 13,
    sizeBytes: 890456
  },
  {
    id: 'lam-3a',
    title: 'Innovative Library Solutions, ILMS Implementation and Usage',
    presenter: 'Yop Sarah Gyang',
    presenterRole: 'Systems Staff, University of Jos Library',
    category: 'training',
    file: '3a.-Innovative-Library-Solutions-ILMS-Implementation-and-Usage-Sarah-Gyang.pdf',
    pages: 6,
    sizeBytes: 331508
  },
  {
    id: 'lam-3b',
    title: 'NewGenLib – What You Need to Know',
    presenter: 'Yop Sarah Gyang',
    presenterRole: 'Systems Staff, University of Jos Library',
    category: 'training',
    file: '3b.-NewGenLib-What-you-need-to-know-Sarah-Gyang.pdf',
    pages: 8,
    sizeBytes: 315230
  },
  {
    id: 'lam-4',
    title: 'Innovative Library Services – Low-Budget Automation Strategies',
    presenter: 'Sylvester I. Ebhonu',
    presenterRole: 'The Digital Librarian',
    category: 'training',
    file: '4.-Innovative-Library-Services-Low-budget-Automation-Strategies-Sylvester-Ebhonu.pdf',
    pages: 22,
    sizeBytes: 1092417
  },
  {
    id: 'lam-5',
    title: 'Starting a Profitable Career in Automation and Innovation in Libraries',
    presenter: 'Patrick Agwu',
    presenterRole: 'University of Ibadan; Chairman, IT Section, Nigerian Library Association',
    category: 'training',
    file: '5.-Starting-a-Profitable-Career-in-Automation-and-Innovation-in-Libraries-Patrick-Agwu.pdf',
    pages: 12,
    sizeBytes: 1145984
  },
  {
    id: 'lam-6',
    title: 'Library Automation Masterclass Assignments 1–3',
    presenter: 'Sylvester I. Ebhonu',
    presenterRole: 'The Digital Librarian',
    category: 'assignments',
    file: '6.-LIBRARY-AUTOMATION-MASTERCLASS-ASSIGNMENTS-1-to-3.pdf',
    pages: 3,
    // Public version: the personal ActiveShelf demo login on page 1 is permanently
    // redacted (page 1 rasterised). The unredacted original is kept privately, outside the repo.
    sizeBytes: 879431,
    note: 'Public version: personal login details have been removed.'
  },
  {
    id: 'lam-brochure',
    title: 'LAM Programme Brochure',
    category: 'brochure',
    file: 'LAM-Brochure-Programme_compressed.pdf',
    pages: 24,
    sizeBytes: 2544462
  }
];

export const lamResourceUrl = (r: LamResource) => LAM_UPLOADS_PATH + r.file;

export function formatFileSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}
