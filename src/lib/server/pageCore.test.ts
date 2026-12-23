import { describe, it, expect } from 'vitest';
import { resolvePage, buildSitemap, siteVerification, cacheHeader, RestFetch, PageDeps } from './pageCore';
import { injectHead, normalizePath, plainDescription, staticPageMeta, STATIC_PAGES } from '../seo/routes';

const SUPA = 'https://proj.supabase.co';

/** Fake Supabase REST: tables of rows; supports eq filters on the query string. */
function fakeRest(tables: Record<string, any[]>, opts: { down?: boolean; missing?: string[] } = {}) {
  const calls: string[] = [];
  const impl: RestFetch = async (url, init) => {
    calls.push(url);
    if (opts.down) throw new Error('network');
    expect(init?.headers?.apikey).toBe('pk');
    const u = new URL(url);
    const table = u.pathname.split('/').pop()!;
    if (opts.missing?.includes(table)) return { status: 404, json: async () => ({ code: 'PGRST205' }) };
    let rows = tables[table] ?? [];
    u.searchParams.forEach((v, k) => {
      if (['select', 'limit', 'order'].includes(k)) return;
      if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k]) === decodeURIComponent(v.slice(3)));
    });
    const limit = Number(u.searchParams.get('limit') || 0);
    return { status: 200, json: async () => (limit ? rows.slice(0, limit) : rows) };
  };
  return { impl, calls };
}

const deps = (f: ReturnType<typeof fakeRest>): PageDeps => ({ supabaseUrl: SUPA, supabaseKey: 'pk', fetchImpl: f.impl });

const POST = {
  title: 'The Future of Libraries', slug: 'the-future-of-libraries-depends-on', excerpt: 'Short excerpt',
  content: '<p>Body</p>', seo_title: 'THE FUTURE OF LIBRARIES - The Digital Librarian', seo_description: 'Original SEO text',
  featured_image: 'https://proj.supabase.co/storage/v1/object/public/media/wp-media/2024/05/a.webp',
  published_at: '2024-05-13', author_name: 'Sylvester', published: true,
};
const DRAFT = { ...POST, title: 'Secret draft title', slug: 'secret-draft', published: false };

describe('paths', () => {
  it('normalises trailing slashes, double slashes and encoding', () => {
    expect(normalizePath('/about/')).toBe('/about');
    expect(normalizePath('//blog//x/')).toBe('/blog/x');
    expect(normalizePath('/a%20b')).toBe('/a b');
    expect(normalizePath('')).toBe('/');
    expect(normalizePath('/?x=1')).toBe('/');
  });
});

describe('resolvePage', () => {
  it('serves fixed pages with their own title and canonical URL (trailing slash tolerated)', async () => {
    const r = await resolvePage('/about/', deps(fakeRest({})));
    expect(r).toMatchObject({ kind: 'page', status: 200 });
    if (r.kind !== 'page') return;
    expect(r.meta.title).toBe('About | The Digital Librarian');
    expect(r.meta.canonical).toBe('https://www.thedigital-librarian.com/about');
    expect(r.meta.index).toBe(true);
  });

  it('gives /services the canonical of /solutions (same page)', async () => {
    const r = await resolvePage('/services', deps(fakeRest({})));
    expect(r.kind === 'page' && r.meta.canonical).toBe('https://www.thedigital-librarian.com/solutions');
  });

  it('serves a published article with its original SEO title, description, image and Article data', async () => {
    const r = await resolvePage('/blog/the-future-of-libraries-depends-on', deps(fakeRest({ blog_posts: [POST] })));
    expect(r).toMatchObject({ kind: 'page', status: 200 });
    if (r.kind !== 'page') return;
    expect(r.meta.title).toBe('THE FUTURE OF LIBRARIES - The Digital Librarian');
    expect(r.meta.description).toBe('Original SEO text');
    expect(r.meta.type).toBe('article');
    expect(r.meta.image).toBe(POST.featured_image);
    expect(r.meta.jsonLd?.[0]).toMatchObject({ '@type': 'Article', datePublished: '2024-05-13', author: { name: 'Sylvester' } });
  });

  it('returns a real 404 for drafts and unknown articles, and only ever queries published rows', async () => {
    const f = fakeRest({ blog_posts: [DRAFT] });
    const r = await resolvePage('/blog/secret-draft', deps(f));
    expect(r).toMatchObject({ kind: 'page', status: 404 });
    expect(r.kind === 'page' && r.meta.index).toBe(false);
    expect(JSON.stringify(r)).not.toContain('Secret draft title');
    expect(f.calls.filter(c => c.includes('/blog_posts?')).every(c => c.includes('published=eq.true'))).toBe(true);
  });

  it('redirects an old WordPress article address to its new /blog address (301)', async () => {
    const r = await resolvePage('/the-future-of-libraries-depends-on/', deps(fakeRest({ blog_posts: [POST] })));
    expect(r).toEqual({ kind: 'redirect', status: 301, location: '/blog/the-future-of-libraries-depends-on', cacheSeconds: 3600 });
  });

  it('does not redirect old addresses of unpublished articles', async () => {
    const r = await resolvePage('/secret-draft/', deps(fakeRest({ blog_posts: [DRAFT] })));
    expect(r).toMatchObject({ kind: 'page', status: 404 });
  });

  it('uses the redirects table first (case-insensitive source), with the configured status', async () => {
    const f = fakeRest({ redirects: [
      { source_path: '/lsa', target: '/initiatives/librarian-spotlight-africa', status_code: 301, is_active: true },
      { source_path: '/old-temp', target: '/events', status_code: 302, is_active: true },
      { source_path: '/off', target: '/blog', status_code: 301, is_active: false },
    ] });
    expect(await resolvePage('/LSA/', deps(f))).toMatchObject({ kind: 'redirect', status: 301, location: '/initiatives/librarian-spotlight-africa' });
    expect(await resolvePage('/old-temp', deps(f))).toMatchObject({ kind: 'redirect', status: 302, location: '/events' });
    expect(await resolvePage('/off', deps(f))).toMatchObject({ kind: 'page', status: 404 });
  });

  it('ignores unsafe redirect targets', async () => {
    const f = fakeRest({ redirects: [
      { source_path: '/a', target: '//evil.example/x', status_code: 301, is_active: true },
      { source_path: '/b', target: 'javascript:alert(1)', status_code: 301, is_active: true },
    ] });
    expect(await resolvePage('/a', deps(f))).toMatchObject({ status: 404 });
    expect(await resolvePage('/b', deps(f))).toMatchObject({ status: 404 });
  });

  it('serves published custom pages at their own address, before old-article redirects', async () => {
    const f = fakeRest({
      pages: [{ title: 'Locate My Library', slug: 'gmlibrary', seo_title: '', seo_description: 'LML campaign', published: true }],
      blog_posts: [{ ...POST, slug: 'gmlibrary' }],
    });
    const r = await resolvePage('/gmlibrary/', deps(f));
    expect(r).toMatchObject({ kind: 'page', status: 200 });
    expect(r.kind === 'page' && r.meta.title).toBe('Locate My Library | The Digital Librarian');
  });

  it('returns 404 for unknown addresses, theme demo pages and missing files', async () => {
    const d = deps(fakeRest({}));
    for (const p of ['/hello-world/', '/blog-packery/', '/category/education/', '/wp-content/uploads/2024/01/x.png', '/a/b/c']) {
      expect(await resolvePage(p, d)).toMatchObject({ kind: 'page', status: 404 });
    }
  });

  it('keeps working before the redirects table exists', async () => {
    const r = await resolvePage('/about', deps(fakeRest({}, { missing: ['redirects'] })));
    expect(r).toMatchObject({ kind: 'page', status: 200 });
  });

  it('never answers 404 when the database is unreachable (serves the page with default tags)', async () => {
    const r = await resolvePage('/blog/anything', deps(fakeRest({}, { down: true })));
    expect(r).toMatchObject({ kind: 'page', status: 200, degraded: true, cacheSeconds: 30 });
  });

  it('marks the admin dashboard as not indexable', async () => {
    const r = await resolvePage('/admin/blog', deps(fakeRest({})));
    expect(r.kind === 'page' && r.meta.index).toBe(false);
  });

  it('redirects /index.html to the home page', async () => {
    expect(await resolvePage('/index.html', deps(fakeRest({})))).toMatchObject({ kind: 'redirect', status: 301, location: '/' });
  });
});

describe('head tags', () => {
  const template = '<html><head>\n<title>Old</title>\n<meta name="description" content="old" />\n</head><body></body></html>';

  it('replaces the title and description and adds canonical, robots and sharing tags', () => {
    const html = injectHead(template, staticPageMeta('/contact')!);
    expect(html).toContain('<title>Contact | The Digital Librarian</title>');
    expect(html.match(/name="description"/g)).toHaveLength(1);
    expect(html).toContain('<link rel="canonical" href="https://www.thedigital-librarian.com/contact" />');
    expect(html).toContain('<meta name="robots" content="index, follow" />');
    expect(html).toContain('property="og:title"');
    expect(html).not.toContain('<title>Old</title>');
  });

  it('escapes database text so it cannot inject markup', async () => {
    const evil = { ...POST, seo_title: '"><script>alert(1)</script>', seo_description: '</script><img src=x onerror=alert(1)>' };
    const r = await resolvePage(`/blog/${POST.slug}`, deps(fakeRest({ blog_posts: [evil] })));
    if (r.kind !== 'page') throw new Error('expected page');
    const html = injectHead(template, r.meta);
    expect(html).not.toContain('<script>alert(1)');
    expect(html).not.toMatch(/<img src=x/);
    expect(html).not.toMatch(/<\/script><img/);
    expect(html).toContain('&quot;&gt;&lt;script&gt;');
  });

  it('adds the Organisation data on the home page and the Search Console code only when valid', () => {
    const home = injectHead(template, staticPageMeta('/')!, { googleVerification: 'abcDEF123_-xyz' });
    expect(home).toContain('"@type":"Organization"');
    expect(home).toContain('<meta name="google-site-verification" content="abcDEF123_-xyz" />');
    expect(injectHead(template, staticPageMeta('/')!, { googleVerification: '"><x' })).not.toContain('google-site-verification');
  });

  it('shortens descriptions to about 160 characters at a word boundary', () => {
    const d = plainDescription('<p>' + 'word '.repeat(100) + '</p>');
    expect(d.length).toBeLessThanOrEqual(160);
    expect(d.endsWith('…')).toBe(true);
  });

  it('every fixed page has a unique title', () => {
    const titles = Object.keys(STATIC_PAGES).map(p => staticPageMeta(p)!.title);
    expect(new Set(titles).size).toBe(titles.length);
  });
});

describe('sitemap', () => {
  it('lists fixed pages and published content only, without test content or duplicates', async () => {
    const xml = await buildSitemap(deps(fakeRest({
      blog_posts: [POST, { ...POST, slug: 'zz-test-p3-a' }],
      events: [{ slug: 'aim-2026', published: true }],
      services: [{ slug: 'research', published: true }],
      pages: [{ slug: 'gmlibrary', updated_at: '2026-12-01T00:00:00Z', published: true }],
    })));
    expect(xml).toContain('<loc>https://www.thedigital-librarian.com/</loc>');
    expect(xml).toContain('<loc>https://www.thedigital-librarian.com/blog/the-future-of-libraries-depends-on</loc><lastmod>2024-05-13</lastmod>');
    expect(xml).toContain('/events/aim-2026');
    expect(xml).toContain('/solutions/research');
    expect(xml).toContain('/gmlibrary</loc><lastmod>2026-12-01</lastmod>');
    expect(xml).not.toContain('zz-test');
    expect(xml).not.toContain('/services<');
    expect(xml).not.toContain('/admin');
    const locs = xml.match(/<loc>/g)!.length;
    expect(new Set(xml.match(/<loc>[^<]+/g)).size).toBe(locs);
  });

  it('still lists the fixed pages when the database is unreachable', async () => {
    const xml = await buildSitemap(deps(fakeRest({}, { down: true })));
    expect(xml).toContain('/lam-resources</loc>');
  });
});

describe('settings and caching', () => {
  it('reads the Search Console code, and tolerates its column not existing yet', async () => {
    expect(await siteVerification(deps(fakeRest({ site_settings: [{ google_site_verification: 'abc' }] })))).toBe('abc');
    expect(await siteVerification(deps(fakeRest({}, { missing: ['site_settings'] })))).toBe('');
  });

  it('caches on the CDN and serves the last good copy if the function fails', () => {
    expect(cacheHeader(300)).toBe('public, max-age=0, s-maxage=300, stale-while-revalidate=86400, stale-if-error=604800');
  });
});
