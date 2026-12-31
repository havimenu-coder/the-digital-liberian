#!/usr/bin/env node
/**
 * Read-only URL and SEO check of a deployment (preview or production).
 *
 *   node scripts/seo/check-urls.mjs <base-url> [--share <vercel-share-url>] [--stage before-migration|after-migration|after-import] [--check-drafts]
 *
 * - Every old WordPress address in docs/cms/phase3-audit/old-wordpress-urls.csv must give
 *   the status expected at the given stage (redirect target, 200 or a real 404).
 * - Fixed pages: 200, own <title>, canonical, index robots tag.
 * - Unknown addresses: 404 + noindex. Admin: noindex. robots.txt and sitemap.xml valid.
 * - LAM: 10 PDFs served as files; /lam and /lame redirects unchanged.
 * Only GET/HEAD requests are made. A Vercel share link (for protected previews) is used
 * only to obtain the access cookie and is never printed.
 */
import fs from 'node:fs';

const args = process.argv.slice(2);
const base = (args[0] || '').replace(/\/+$/, '');
const opt = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const share = opt('--share');
const stage = opt('--stage') || 'before-migration';
if (!/^(https:\/\/|http:\/\/localhost[:/])/.test(base)) { console.error('Usage: check-urls.mjs <https://base> [--share <url>] [--stage ...]'); process.exit(2); }

let cookie = '';
if (share) {
  const r = await fetch(share, { redirect: 'manual' });
  const set = r.headers.getSetCookie?.() ?? [];
  cookie = set.map(c => c.split(';')[0]).join('; ');
  if (!cookie) { console.error('Could not obtain access from the share link (status ' + r.status + ').'); process.exit(2); }
}
const get = (path, method = 'GET') => fetch(base + path, { method, redirect: 'manual', headers: cookie ? { cookie } : {} });

const results = [];
const record = (group, path, ok, detail) => results.push({ group, path, ok, detail });
const title = html => (html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '';
const canonical = html => (html.match(/<link rel="canonical" href="([^"]+)"/i) || [])[1] || '';
const robots = html => (html.match(/<meta name="robots" content="([^"]+)"/i) || [])[1] || '';
const og = (html, prop) => (html.match(new RegExp(`<meta property="og:${prop}" content="([^"]*)"`, 'i')) || [])[1] || '';
const checkDrafts = args.includes('--check-drafts');

// 0. Function health
{
  const r = await get('/api/page?__health=1');
  const body = await r.text();
  record('health', '/api/page?__health=1', r.status === 200 && /"template":true/.test(body) && /"configured":true/.test(body), `${r.status} ${body.slice(0, 80)}`);
}

// 1. Fixed pages
const fixed = ['/', '/about', '/about/sylvester-ebhonu', '/about/team', '/solutions', '/services', '/upskilling-library', '/blog',
  '/initiatives', '/initiatives/librarian-spotlight-africa', '/initiatives/upskill-connect-village', '/events', '/contact', '/lam-resources'];
const titles = new Set();
for (const p of fixed) {
  const r = await get(p); const html = await r.text();
  const t = title(html); titles.add(t);
  const want = p === '/services' ? '/solutions' : p;
  const ok = r.status === 200 && t && canonical(html) === `https://www.thedigital-librarian.com${want === '/' ? '/' : want}`
    && robots(html) === 'index, follow' && /<div id="root">/.test(html) && /\/assets\/index-[\w-]+\.js/.test(html)
    // social sharing previews: title, description, image and address for WhatsApp/LinkedIn/Facebook
    && og(html, 'title') === t && og(html, 'description').length > 20 && /^https:\/\//.test(og(html, 'image')) && og(html, 'url') === canonical(html);
  record('fixed page', p, ok, `${r.status} "${t}" canonical=${canonical(html)}`);
}
record('fixed page', '(unique titles)', titles.size === fixed.length - 1, `${titles.size} distinct titles for ${fixed.length} pages (/services shares /solutions)`);

// 2. Old WordPress addresses
const csv = fs.readFileSync(new URL('../../docs/cms/phase3-audit/old-wordpress-urls.csv', import.meta.url), 'utf8').trim().split(/\r?\n/).slice(1);
const parse = line => { const out = []; let cur = '', q = false; for (const ch of line) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
for (const line of csv) {
  const [type, path, category, dest] = parse(line);
  const r = await get(path);
  const loc = r.headers.get('location') || '';
  let expected;
  if (category === 'Working') expected = path === '/lam/' || path === '/lame/' ? { status: [307, 308], loc: '/lam-resources/' } : { status: [200] };
  else if (category === 'Requires redirect' && stage !== 'before-migration' && !/once that page is restored/.test(line)) expected = { status: [301], loc: dest };
  else if (category === 'Recoverable content' && type === 'post' && stage === 'after-import') expected = { status: [301], loc: dest };
  else expected = { status: [404] };
  const locOk = !expected.loc || decodeURI(loc.replace(/^https:\/\/[^/]+/, '')) === decodeURI(expected.loc);
  record(`old ${type}: ${category}`, path, expected.status.includes(r.status) && locOk, `${r.status}${loc ? ' -> ' + loc : ''} (expected ${expected.status.join('/')}${expected.loc ? ' -> ' + expected.loc : ''})`);
  await r.arrayBuffer().catch(() => {});
}

// 2b. Draft privacy: imported (unpublished) articles must not be reachable or listed
if (checkDrafts) {
  const sm = await (await get('/sitemap.xml')).text();
  for (const line of csv) {
    const [type, path, category, dest] = parse(line);
    if (type !== 'post' || category !== 'Recoverable content') continue;
    const r = await get(dest); await r.text();
    record('draft privacy', dest, r.status === 404 && !sm.includes(dest + '<'), `${r.status}${sm.includes(dest + '<') ? ' LISTED IN SITEMAP' : ''}`);
  }
}

// 3. Not found and admin
for (const p of ['/definitely-not-a-page-zz', '/blog/no-such-article-zz', '/events/no-such-event-zz', '/a/b/c']) {
  const r = await get(p); const html = await r.text();
  record('not found', p, r.status === 404 && robots(html) === 'noindex, follow', `${r.status} robots=${robots(html)}`);
}
{
  const r = await get('/admin'); await r.text();
  record('admin', '/admin', r.status === 200 && /noindex/.test(r.headers.get('x-robots-tag') || ''), `${r.status} x-robots-tag=${r.headers.get('x-robots-tag')}`);
}

// 4. robots.txt and sitemap.xml
{
  const r = await get('/robots.txt'); const t = await r.text();
  record('robots', '/robots.txt', r.status === 200 && /text\/plain/.test(r.headers.get('content-type') || '') && /Disallow: \/admin/.test(t) && /Sitemap: https:\/\/www\.thedigital-librarian\.com\/sitemap\.xml/.test(t), `${r.status} ${r.headers.get('content-type')}`);
  const s = await get('/sitemap.xml'); const x = await s.text();
  const locs = (x.match(/<loc>/g) || []).length;
  record('sitemap', '/sitemap.xml', s.status === 200 && /xml/.test(s.headers.get('content-type') || '') && locs >= 13 && !/zz-test|\/admin/.test(x), `${s.status} ${locs} URLs`);
}

// Google Search Console ownership file (client's account): served directly, no redirect
{
  const name = 'googled28250957bd2deae.html';
  const r = await get('/' + name); const t = await r.text();
  record('verification', '/' + name, r.status === 200 && t === `google-site-verification: ${name}`, `${r.status}`);
}

// 5. LAM
const lam = ['1a.-Mastering-Proprietary-LMS-Case-Study-ActiveShelf-Libtech.pdf', '6.-LIBRARY-AUTOMATION-MASTERCLASS-ASSIGNMENTS-1-to-3.pdf', 'LAM-Brochure-Programme_compressed.pdf'];
for (const f of lam) {
  const r = await get('/wp-content/uploads/2024/08/' + f, 'HEAD');
  record('LAM', f, r.status === 200 && r.headers.get('content-type') === 'application/pdf', `${r.status} ${r.headers.get('content-type')}`);
}

const failed = results.filter(r => !r.ok);
const groups = {};
for (const r of results) { const g = (groups[r.group] ||= { pass: 0, fail: 0 }); r.ok ? g.pass++ : g.fail++; }
console.log(`Stage: ${stage}  Base: ${base}`);
for (const [g, c] of Object.entries(groups)) console.log(`  ${c.fail ? 'FAIL' : 'ok  '} ${g}: ${c.pass}/${c.pass + c.fail}`);
if (failed.length) { console.log('\nFailures:'); failed.slice(0, 40).forEach(f => console.log(`  ${f.group} | ${f.path} | ${f.detail}`)); }
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
const out = opt('--json'); if (out) fs.writeFileSync(out, JSON.stringify(results, null, 1));
process.exit(failed.length ? 1 : 0);
