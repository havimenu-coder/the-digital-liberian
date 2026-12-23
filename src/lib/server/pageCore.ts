/**
 * Server-side routing for page requests (api/page.ts, api/sitemap.ts). Dependency-free
 * and unit-tested with a fake fetch.
 *
 * For every page address it decides one of:
 *  - redirect: an entry in the `redirects` table, or an old WordPress article
 *    address (/<slug>/) whose article now lives at /blog/<slug>;
 *  - page (200) with its own title, description, canonical URL and sharing tags;
 *  - not found (404), returned with a real 404 status.
 * Only published content is read (the public key cannot read drafts, and every query
 * also filters published=true), so unpublished titles never appear in page heads.
 * If Supabase cannot be reached, the page is served normally with default tags and a
 * short cache time, never as a 404.
 */
import {
  PageMeta, staticPageMeta, notFoundMeta, canonicalUrl, fullTitle, plainDescription, absoluteUrl,
  articleJsonLd, normalizePath, STATIC_PAGES, ALIASES, SITE_URL, DEFAULT_DESCRIPTION, DEFAULT_IMAGE,
} from '../seo/routes.js';

export type RestFetch = (url: string, init?: { headers?: Record<string, string> }) => Promise<{
  status: number;
  json(): Promise<any>;
}>;

export interface PageDeps {
  supabaseUrl: string;
  supabaseKey: string;
  fetchImpl: RestFetch;
}

export type PageResult =
  | { kind: 'page'; status: 200 | 404; meta: PageMeta; cacheSeconds: number; degraded?: boolean }
  | { kind: 'redirect'; status: 301 | 302 | 307 | 308; location: string; cacheSeconds: number };

class UpstreamError extends Error {}

/** Reads rows through Supabase's REST API with the public (publishable) key. */
async function rows(deps: PageDeps, table: string, query: string): Promise<any[]> {
  if (!deps.supabaseUrl || !deps.supabaseKey) throw new UpstreamError('not configured');
  let res;
  try {
    res = await deps.fetchImpl(`${deps.supabaseUrl}/rest/v1/${table}?${query}`, { headers: { apikey: deps.supabaseKey } });
  } catch {
    throw new UpstreamError('unreachable');
  }
  if (res.status !== 200) throw new UpstreamError(`HTTP ${res.status}`);
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

const eq = (v: string) => `eq.${encodeURIComponent(v)}`;
const SLUG = /^[a-z0-9][a-z0-9._~%-]*$/i;

/** Redirect targets must be a site path or an https address. */
function safeTarget(target: string): string | null {
  const t = String(target || '').trim();
  if (/^\/(?!\/)/.test(t)) return t;
  if (/^https:\/\/[^\s]+$/i.test(t)) return t;
  return null;
}

async function findRedirect(deps: PageDeps, path: string): Promise<PageResult | null> {
  let found: any[] = [];
  try {
    found = await rows(deps, 'redirects', `select=target,status_code&is_active=eq.true&source_path=${eq(path.toLowerCase())}&limit=1`);
  } catch (e) {
    // A missing table (before the migration) or a temporary error must not break pages.
    if (e instanceof UpstreamError) return null;
    throw e;
  }
  const r = found[0];
  const location = r && safeTarget(r.target);
  if (!location) return null;
  const status = [301, 302, 307, 308].includes(Number(r.status_code)) ? Number(r.status_code) : 301;
  return { kind: 'redirect', status: status as 301, location, cacheSeconds: 3600 };
}

const page = (meta: PageMeta, cacheSeconds = 300): PageResult => ({ kind: 'page', status: 200, meta, cacheSeconds });
// Short cache for "not found": a page or article that is published shortly afterwards
// becomes reachable within a minute (CDN caches cannot be purged without a secret token).
const notFound = (path: string): PageResult => ({ kind: 'page', status: 404, meta: notFoundMeta(path), cacheSeconds: 60 });

function articleMeta(p: any): PageMeta {
  const url = canonicalUrl(`/blog/${p.slug}`);
  const title = fullTitle(p.seo_title || p.title);
  const description = plainDescription(p.seo_description || p.excerpt || p.content) || DEFAULT_DESCRIPTION;
  const image = absoluteUrl(p.featured_image) || DEFAULT_IMAGE;
  const published = p.published_at ? String(p.published_at) : undefined;
  return {
    title, description, canonical: url, index: true, type: 'article', image,
    publishedTime: published, author: p.author_name || undefined,
    jsonLd: [articleJsonLd({ title: p.title, description, url, image, published, author: p.author_name })],
  };
}

/** Decides what to return for one page address. */
export async function resolvePage(rawPath: string, deps: PageDeps): Promise<PageResult> {
  const path = normalizePath(rawPath);
  const lower = path.toLowerCase();

  // The admin dashboard is served normally but must never be indexed.
  if (lower === '/admin' || lower.startsWith('/admin/')) {
    return page({ title: fullTitle('Admin'), description: '', canonical: canonicalUrl('/admin'), index: false }, 300);
  }

  if (lower === '/index.html') return { kind: 'redirect', status: 301, location: '/', cacheSeconds: 3600 };

  try {
    const redirect = await findRedirect(deps, path);
    if (redirect) return redirect;

    // Fixed pages' head tags only change with a code release, so the CDN may keep them
    // for an hour (fewer function runs). Page content itself is loaded live in the browser.
    const fixed = staticPageMeta(path);
    if (fixed) return page(fixed, 3600);

    let m: RegExpMatchArray | null;
    if ((m = path.match(/^\/blog\/([^/]+)$/)) && SLUG.test(m[1])) {
      const [p] = await rows(deps, 'blog_posts',
        `select=title,slug,excerpt,content,seo_title,seo_description,featured_image,published_at,author_name&published=eq.true&slug=${eq(m[1].toLowerCase())}&limit=1`);
      return p ? page(articleMeta(p)) : notFound(path);
    }
    if ((m = path.match(/^\/events\/([^/]+)$/)) && SLUG.test(m[1])) {
      const [e] = await rows(deps, 'events', `select=title,slug,tagline,description,flyer_url&published=eq.true&slug=${eq(m[1].toLowerCase())}&limit=1`);
      return e ? page({
        title: fullTitle(e.title), description: plainDescription(e.tagline || e.description) || DEFAULT_DESCRIPTION,
        canonical: canonicalUrl(`/events/${e.slug}`), index: true, type: 'website', image: absoluteUrl(e.flyer_url) || DEFAULT_IMAGE,
      }) : notFound(path);
    }
    if ((m = path.match(/^\/(solutions|services)\/([^/]+)$/)) && SLUG.test(m[2])) {
      const [s] = await rows(deps, 'services', `select=title,slug,short_description,image_url&published=eq.true&slug=${eq(m[2].toLowerCase())}&limit=1`);
      return s ? page({
        title: fullTitle(s.title), description: plainDescription(s.short_description) || DEFAULT_DESCRIPTION,
        canonical: canonicalUrl(`/solutions/${s.slug}`), index: true, type: 'website', image: absoluteUrl(s.image_url) || DEFAULT_IMAGE,
      }) : notFound(path);
    }
    if ((m = path.match(/^\/([^/]+)$/)) && SLUG.test(m[1])) {
      const slug = m[1].toLowerCase();
      const [cp] = await rows(deps, 'pages', `select=title,slug,seo_title,seo_description,featured_image&published=eq.true&slug=${eq(slug)}&limit=1`);
      if (cp) {
        return page({
          title: fullTitle(cp.seo_title || cp.title), description: plainDescription(cp.seo_description) || DEFAULT_DESCRIPTION,
          canonical: canonicalUrl(`/${cp.slug}`), index: true, type: 'website', image: absoluteUrl(cp.featured_image) || DEFAULT_IMAGE,
        });
      }
      // Old WordPress article address (/<slug>/) → the article's new address.
      const [post] = await rows(deps, 'blog_posts', `select=slug&published=eq.true&slug=${eq(slug)}&limit=1`);
      // 5 minutes, so unpublishing an article also stops its old-address redirect soon.
      if (post) return { kind: 'redirect', status: 301, location: `/blog/${post.slug}`, cacheSeconds: 300 };
    }
    return notFound(path);
  } catch (e) {
    if (!(e instanceof UpstreamError)) throw e;
    // Database unavailable: serve the page with default tags; never claim "not found".
    return {
      kind: 'page', status: 200, degraded: true, cacheSeconds: 30,
      meta: { title: fullTitle(''), description: DEFAULT_DESCRIPTION, canonical: canonicalUrl(path), index: true, image: DEFAULT_IMAGE },
    };
  }
}

/** Search Console verification code from site settings (empty if unavailable). */
export async function siteVerification(deps: PageDeps): Promise<string> {
  try {
    const [s] = await rows(deps, 'site_settings', 'select=google_site_verification&limit=1');
    return String(s?.google_site_verification || '');
  } catch {
    return '';
  }
}

const xmlEscape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const isTest = (slug: string) => /^zz-test/i.test(slug);
const day = (v: unknown) => (v ? String(v).slice(0, 10) : undefined);

/** XML sitemap of all published, indexable pages. */
export async function buildSitemap(deps: PageDeps): Promise<string> {
  const entries: { loc: string; lastmod?: string }[] = Object.keys(STATIC_PAGES)
    .filter(p => !(p in ALIASES))
    .map(p => ({ loc: canonicalUrl(p) }));
  const [posts, events, services, pages] = await Promise.all([
    rows(deps, 'blog_posts', 'select=slug,published_at&published=eq.true&order=published_at.desc').catch(() => []),
    rows(deps, 'events', 'select=slug,date&published=eq.true').catch(() => []),
    rows(deps, 'services', 'select=slug&published=eq.true').catch(() => []),
    rows(deps, 'pages', 'select=slug,updated_at&published=eq.true').catch(() => []),
  ]);
  const ok = (s: any) => s && typeof s.slug === 'string' && SLUG.test(s.slug) && !isTest(s.slug);
  posts.filter(ok).forEach(p => entries.push({ loc: canonicalUrl(`/blog/${p.slug}`), lastmod: day(p.published_at) }));
  events.filter(ok).forEach(e => entries.push({ loc: canonicalUrl(`/events/${e.slug}`) }));
  services.filter(ok).forEach(s => entries.push({ loc: canonicalUrl(`/solutions/${s.slug}`) }));
  pages.filter(ok).filter(p => !(`/${p.slug}` in STATIC_PAGES)).forEach(p => entries.push({ loc: canonicalUrl(`/${p.slug}`), lastmod: day(p.updated_at) }));
  const seen = new Set<string>();
  const body = entries
    .filter(e => (seen.has(e.loc) ? false : (seen.add(e.loc), true)))
    .map(e => `  <url><loc>${xmlEscape(e.loc)}</loc>${e.lastmod ? `<lastmod>${xmlEscape(e.lastmod)}</lastmod>` : ''}</url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

/** Cache-Control for a page response (CDN caching; browsers always revalidate). */
export function cacheHeader(seconds: number): string {
  return `public, max-age=0, s-maxage=${seconds}, stale-while-revalidate=86400, stale-if-error=604800`;
}

export { SITE_URL };
