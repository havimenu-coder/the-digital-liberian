/**
 * Search-engine metadata shared by the server page function (api/page.ts) and the
 * browser (document title updates during in-app navigation). Pure functions only.
 *
 * Titles and descriptions of the fixed pages are taken from each page's own heading
 * and introduction. Articles, events, solutions and custom pages use their database
 * fields. Every value placed in HTML goes through escapeHtml.
 */

export const SITE_URL = 'https://www.thedigital-librarian.com';
export const SITE_NAME = 'The Digital Librarian';
export const DEFAULT_TITLE = 'The Digital Librarian | Making Knowledge, Technology and Opportunity Work for You';
export const DEFAULT_DESCRIPTION =
  'The Digital Librarian is a professional platform for digital solutions, learning, research, libraries, technology and capacity building.';
export const DEFAULT_IMAGE = `${SITE_URL}/images/brand/the-digital-librarian-logo.png`;
export const TITLE_SUFFIX = ` | ${SITE_NAME}`;

export interface PageMeta {
  title: string;
  description: string;
  /** Absolute canonical URL. */
  canonical: string;
  /** Index the page (false adds noindex). */
  index: boolean;
  type?: 'website' | 'article';
  image?: string;
  publishedTime?: string;
  author?: string;
  /** Structured data objects (JSON-LD). */
  jsonLd?: object[];
}

/** Fixed pages of the site: path → title (without suffix) and description. */
export const STATIC_PAGES: Record<string, { title: string; description: string }> = {
  '/': { title: '', description: DEFAULT_DESCRIPTION },
  '/about': {
    title: 'About',
    description: 'The Digital Librarian (TheDL) is a professional platform making knowledge, technology and opportunity accessible and practical for individuals, professionals, libraries, institutions and organisations.',
  },
  '/about/sylvester-ebhonu': {
    title: 'Sylvester Israel Ebhonu',
    description: 'A global capacity builder, digital leader, and media and information professional helping to raise purpose-driven teams and providing cutting-edge information and media solutions.',
  },
  '/about/team': {
    title: 'Our Team',
    description: 'The professionals, researchers and regional coordinators advancing the mission of The Digital Librarian and its initiatives across Africa and beyond.',
  },
  '/solutions': {
    title: 'What We Do',
    description: 'Library and information solutions, research and scholarly support, AI and digital literacy, capacity building, and ICT and media solutions from The Digital Librarian.',
  },
  '/upskilling-library': {
    title: 'Upskilling Library & Resources',
    description: 'Learn. Explore. Keep growing. Practical learning assets, published books by Sylvester Ebhonu, and a directory of vetted AI productivity tools.',
  },
  '/blog': {
    title: 'Blog',
    description: 'Practical perspectives, professional reflections and updates on AI, digital literacy, research, libraries, education and technology.',
  },
  '/initiatives': {
    title: 'Initiatives',
    description: 'Communities, programmes and movements that create opportunities for people to learn, connect and contribute.',
  },
  '/initiatives/librarian-spotlight-africa': {
    title: 'Librarian Spotlight Africa',
    description: 'Amplifying impact to inspire positive change: recognising and celebrating the exemplary contributions of librarians across the African continent.',
  },
  '/initiatives/upskill-connect-village': {
    title: 'Upskill & Connect Village',
    description: "Don't just learn. Connect. A professional learning community for people who want to keep learning, exchange ideas, discover opportunities and connect with peers.",
  },
  '/events': {
    title: 'Events',
    description: 'Upcoming webinars, hands-on masterclasses and past session archives led by Sylvester Ebhonu and industry experts.',
  },
  '/contact': {
    title: 'Contact',
    description: 'Book a consultation, discuss partnerships or invite Sylvester Ebhonu to speak. Connect with The Digital Librarian.',
  },
  '/lam-resources': {
    title: 'Library Automation Masterclass (LAM) Resources',
    description: 'Access training materials, presentations, practical assignments and programme resources from the Library Automation Masterclass.',
  },
};

/** Addresses that show the same page as another address (canonical points to the main one). */
export const ALIASES: Record<string, string> = { '/services': '/solutions' };

/** Normalises a request path: decoded, no trailing slash (except "/"), no duplicate slashes. */
export function normalizePath(raw: string): string {
  let p = String(raw || '/').split(/[?#]/)[0];
  try { p = decodeURIComponent(p); } catch { /* keep as is */ }
  p = ('/' + p).replace(/\/{2,}/g, '/');
  if (p.length > 1) p = p.replace(/\/+$/, '');
  return p || '/';
}

export const canonicalUrl = (path: string) => SITE_URL + (normalizePath(path) === '/' ? '/' : normalizePath(path));

export const fullTitle = (title: string) => (title ? (title.includes(SITE_NAME) ? title : title + TITLE_SUFFIX) : DEFAULT_TITLE);

/** Plain text for a meta description: tags removed, whitespace collapsed, at most ~160 characters. */
export function plainDescription(text: string | undefined | null, max = 160): string {
  const t = String(text || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 30)).trim() + '…';
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Absolute URL for images given as site paths. */
export const absoluteUrl = (url: string | undefined) =>
  !url ? undefined : /^https?:\/\//i.test(url) ? url : url.startsWith('/') ? SITE_URL + url : undefined;

/** Metadata for a fixed page, or null if the path is not one. */
export function staticPageMeta(path: string): PageMeta | null {
  const p = normalizePath(path);
  const target = ALIASES[p] ?? p;
  const page = STATIC_PAGES[target];
  if (!page) return null;
  return {
    title: fullTitle(page.title),
    description: page.description,
    canonical: canonicalUrl(target),
    index: true,
    type: 'website',
    image: DEFAULT_IMAGE,
    jsonLd: target === '/' ? [organizationJsonLd()] : undefined,
  };
}

export function organizationJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_NAME,
    url: SITE_URL + '/',
    logo: DEFAULT_IMAGE,
    founder: { '@type': 'Person', name: 'Sylvester Israel Ebhonu' },
  };
}

export function articleJsonLd(a: { title: string; description: string; url: string; image?: string; published?: string; author?: string }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: a.title.slice(0, 110),
    description: a.description,
    mainEntityOfPage: a.url,
    ...(a.image ? { image: [a.image] } : {}),
    ...(a.published ? { datePublished: a.published } : {}),
    ...(a.author ? { author: { '@type': 'Person', name: a.author } } : {}),
    publisher: { '@type': 'Organization', name: SITE_NAME, logo: { '@type': 'ImageObject', url: DEFAULT_IMAGE } },
  };
}

/** Metadata for the "page not found" response. */
export const notFoundMeta = (path: string): PageMeta => ({
  title: fullTitle('Page Not Found'),
  description: 'The page you are looking for could not be found.',
  canonical: canonicalUrl(path),
  index: false,
});

/** JSON for a <script type="application/ld+json"> block, safe against "</script>" breakouts. */
export const jsonLdText = (data: object) => JSON.stringify(data).replace(/</g, '\\u003c');

/** The <head> tags for a page (the <title> is set separately). */
export function headTags(meta: PageMeta, extra: { googleVerification?: string } = {}): string {
  const tags = [
    `<meta name="description" content="${escapeHtml(meta.description)}" />`,
    `<link rel="canonical" href="${escapeHtml(meta.canonical)}" />`,
    `<meta name="robots" content="${meta.index ? 'index, follow' : 'noindex, follow'}" />`,
    `<meta property="og:site_name" content="${escapeHtml(SITE_NAME)}" />`,
    `<meta property="og:type" content="${meta.type ?? 'website'}" />`,
    `<meta property="og:title" content="${escapeHtml(meta.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(meta.description)}" />`,
    `<meta property="og:url" content="${escapeHtml(meta.canonical)}" />`,
    `<meta name="twitter:card" content="${meta.image ? 'summary_large_image' : 'summary'}" />`,
    `<meta name="twitter:title" content="${escapeHtml(meta.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(meta.description)}" />`,
  ];
  if (meta.image) {
    tags.push(`<meta property="og:image" content="${escapeHtml(meta.image)}" />`);
    tags.push(`<meta name="twitter:image" content="${escapeHtml(meta.image)}" />`);
  }
  if (meta.publishedTime) tags.push(`<meta property="article:published_time" content="${escapeHtml(meta.publishedTime)}" />`);
  if (meta.author) tags.push(`<meta property="article:author" content="${escapeHtml(meta.author)}" />`);
  if (extra.googleVerification && /^[A-Za-z0-9_-]{10,100}$/.test(extra.googleVerification)) {
    tags.push(`<meta name="google-site-verification" content="${extra.googleVerification}" />`);
  }
  for (const data of meta.jsonLd ?? []) tags.push(`<script type="application/ld+json">${jsonLdText(data)}</script>`);
  return tags.join('\n    ');
}

/**
 * Puts the page's metadata into the built index.html: replaces the <title> and the
 * default description, and adds the other tags before </head>.
 */
export function injectHead(template: string, meta: PageMeta, extra: { googleVerification?: string } = {}): string {
  let html = template.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(meta.title)}</title>`);
  html = html.replace(/\s*<meta\s+name="description"[^>]*>/i, '');
  return html.replace(/<\/head>/i, `    ${headTags(meta, extra)}\n  </head>`);
}
