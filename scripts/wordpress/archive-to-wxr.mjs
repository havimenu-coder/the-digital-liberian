#!/usr/bin/env node
/**
 * Builds a WordPress export file (WXR 1.2) from Internet Archive copies of articles and
 * pages of the old site that no longer exist anywhere else. Read-only: it only GETs
 * public archived pages and writes local files.
 *
 *   node scripts/wordpress/archive-to-wxr.mjs --list <items.json> --out <file.xml> --report <report.json>
 *
 * items.json: [{ "url": "https://thedigital-librarian.com/<slug>/", "timestamp": "20251112..." }, ...]
 *
 * Each page is fetched in the Archive's raw mode (".../<timestamp>id_/<url>"): the original
 * HTML without the Archive toolbar and without rewritten links. Any remaining archive URL
 * wrappers are removed. Kept per item: title, original SEO title/description, publication
 * date, author display name, categories, tags, slug, WordPress id, featured image and the
 * article body only (no header, footer, sharing buttons, comments or related posts).
 * Nothing is invented: missing fields are reported, not filled in.
 */
import fs from 'node:fs';
import { JSDOM } from 'jsdom';

const args = process.argv.slice(2);
const arg = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const listFile = arg('--list'), out = arg('--out'), reportFile = arg('--report');
if (!listFile || !out) {
  console.error('Usage: archive-to-wxr.mjs --list <items.json> --out <file.xml> [--report <report.json>]');
  process.exit(1);
}
const PUBLIC_SITE = 'https://thedigital-librarian.com';
const sleep = ms => new Promise(r => setTimeout(r, ms));

/** Removes Internet Archive URL wrappers: https://web.archive.org/web/<ts>[xx_]/<original> -> <original> */
export const unwrapArchiveUrl = u => String(u || '')
  .replace(/^(?:https?:)?\/\/web\.archive\.org\/web\/\d{1,14}(?:[a-z]{2}_)?\/(https?:\/\/)?/i, (_, scheme) => scheme || 'https://')
  .replace(/^\/web\/\d{1,14}(?:[a-z]{2}_)?\/(https?:\/\/)?/i, (_, scheme) => scheme || 'https://');

const cdata = v => `<![CDATA[${String(v ?? '').replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;

async function fetchArchived(url, timestamp) {
  const src = `https://web.archive.org/web/${timestamp}id_/${url}`;
  let last = '';
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      const res = await fetch(src, { redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (site owner content recovery)' } });
      if (res.ok) return { html: await res.text(), archiveUrl: `https://web.archive.org/web/${timestamp}/${url}` };
      if (res.status === 404) return { error: 'not archived (404)' };
      last = `HTTP ${res.status}`;
      // 429 = rate limited: wait much longer before trying again.
      await sleep(res.status === 429 ? 60000 * attempt : 5000 * attempt);
      continue;
    } catch (e) { last = e.message; }
    await sleep(5000 * attempt);
  }
  return { error: `the Internet Archive did not respond (${last}) after 6 attempts` };
}

function ldGraph(doc) {
  const nodes = [];
  for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const d = JSON.parse(s.textContent);
      (Array.isArray(d) ? d : d['@graph'] || [d]).forEach(n => nodes.push(n));
    } catch { /* ignore malformed blocks */ }
  }
  return nodes;
}

const meta = (doc, sel) => doc.querySelector(sel)?.getAttribute('content')?.trim() || '';
const stripSiteName = t => String(t || '').replace(/\s*[-–|]\s*The Digital Librarian\s*$/i, '').trim();

/** Article body: the WordPress content area, falling back to the Elementor page body. */
function extractBody(doc, kind) {
  const candidates = kind === 'post'
    ? ['.entry-content', '.elementor-widget-theme-post-content .elementor-widget-container', 'article .post-content']
    : ['[data-elementor-type="wp-page"]', '.entry-content', 'main'];
  let el = null;
  for (const sel of candidates) { el = doc.querySelector(sel); if (el && el.textContent.trim().length > 20) break; }
  if (!el) return '';
  const body = el.cloneNode(true);
  // Page furniture that is not article content.
  body.querySelectorAll([
    'script', 'style', 'noscript', 'form', 'iframe[src*="archive.org"]',
    '.sharedaddy', '.sd-sharing-enabled', '.jp-relatedposts', '#jp-relatedposts', '.wp-block-jetpack-subscriptions',
    '.post-navigation', '.navigation', '.comments-area', '#comments', '.author-box', '.related-posts',
    '[data-elementor-type="header"]', '[data-elementor-type="footer"]', '.elementor-location-header', '.elementor-location-footer',
    '.elementor-widget-nav-menu', '.elementor-menu-toggle', '.elementor-widget-social-icons', '.elementor-widget-share-buttons',
    '.elementor-widget-post-navigation', '.elementor-widget-posts', '.elementor-widget-post-comments', '.elementor-widget-author-box',
  ].join(', ')).forEach(n => n.remove());
  // Lazy-loaded images: use the real address; drop responsive sets (they list archived copies).
  body.querySelectorAll('img').forEach(img => {
    const real = img.getAttribute('data-src') || img.getAttribute('data-lazy-src') || img.getAttribute('data-orig-file') || img.getAttribute('src');
    if (real) img.setAttribute('src', unwrapArchiveUrl(real));
    ['srcset', 'data-srcset', 'sizes', 'data-src', 'data-lazy-src', 'data-lazy-srcset', 'loading', 'decoding'].forEach(a => img.removeAttribute(a));
  });
  body.querySelectorAll('[href]').forEach(a => a.setAttribute('href', unwrapArchiveUrl(a.getAttribute('href'))));
  body.querySelectorAll('[src]').forEach(a => a.setAttribute('src', unwrapArchiveUrl(a.getAttribute('src'))));
  return body.innerHTML.trim();
}

function parse(html, url) {
  const doc = new JSDOM(html).window.document;
  const bodyClass = doc.body?.getAttribute('class') || '';
  const kind = /\bsingle-post\b/.test(bodyClass) ? 'post' : /\bpage\b|page-template|page-id-/.test(bodyClass) ? 'page' : 'unknown';
  const wpId = (bodyClass.match(/\b(?:postid|page-id)-(\d+)\b/) || [])[1] || '';
  const graph = ldGraph(doc);
  const article = graph.find(n => ['BlogPosting', 'Article', 'NewsArticle'].includes(n['@type'])) || {};
  const authorId = article.author?.['@id'];
  const person = graph.find(n => n['@type'] === 'Person' && (!authorId || n['@id'] === authorId));
  const canonical = unwrapArchiveUrl(doc.querySelector('link[rel="canonical"]')?.getAttribute('href') || url);
  const slug = new URL(canonical).pathname.split('/').filter(Boolean).pop() || '';
  const categories = String(article.articleSection || '').split(',').map(s => s.trim()).filter(Boolean);
  const tags = [...new Set([...doc.querySelectorAll('meta[property="article:tag"]')].map(m => m.getAttribute('content').trim())
    .concat(String(article.keywords || '').split(',').map(s => s.trim())).filter(Boolean))];
  const published = article.datePublished || meta(doc, 'meta[property="article:published_time"]');
  const modified = article.dateModified || meta(doc, 'meta[property="article:modified_time"]');
  const title = stripSiteName(meta(doc, 'meta[property="og:title"]') || article.headline || doc.querySelector('h1')?.textContent || '');
  const featured = unwrapArchiveUrl(meta(doc, 'meta[property="og:image"]') || article.image?.url || '');
  const content = extractBody(doc, kind);
  return {
    kind, wpId, slug, canonical, title,
    seoTitle: (doc.querySelector('title')?.textContent || '').trim(),
    seoDescription: meta(doc, 'meta[name="description"]') || meta(doc, 'meta[property="og:description"]'),
    published, modified, author: person?.name || '', categories, tags,
    featured: /\/wp-content\/uploads\//.test(featured) ? featured : '',
    content,
    words: content.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean).length,
    images: [...new JSDOM(`<body>${content}</body>`).window.document.querySelectorAll('img')].map(i => i.getAttribute('src')),
    downloads: [...new JSDOM(`<body>${content}</body>`).window.document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')).filter(h => /\.(pdf|docx?|pptx?|xlsx?|zip)(\?|$)/i.test(h)),
  };
}

const wpDate = iso => {
  // Keep the publication date/time as stated by the old site (its own time zone offset).
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})/.exec(iso || '');
  return m ? `${m[1]} ${m[2]}` : '';
};

const items = JSON.parse(fs.readFileSync(listFile, 'utf8'));
const results = [];
let attachmentId = 910000000;
const xmlItems = [];
for (const it of items) {
  const got = await fetchArchived(it.url, it.timestamp);
  if (got.error) { results.push({ url: it.url, timestamp: it.timestamp, status: 'unsuccessful', problems: [got.error] }); continue; }
  const p = parse(got.html, it.url);
  const problems = [];
  if (!p.title) problems.push('no title');
  if (!p.published) problems.push('no publication date');
  if (!p.author) problems.push('no author name');
  if (!p.content || p.words < 30) problems.push(`little or no body text (${p.words} words)`);
  if (!p.categories.length && p.kind === 'post') problems.push('no categories');
  if (p.kind === 'unknown') problems.push('could not tell whether it is a post or a page');
  results.push({ url: it.url, archiveUrl: got.archiveUrl, ...p, content: undefined, problems });

  if (!p.content) continue;
  const metaRows = [];
  let thumb = null;
  if (p.featured) {
    thumb = ++attachmentId;
    xmlItems.push(`  <item>\n    <title>${cdata(p.featured.split('/').pop())}</title>\n    <wp:post_id>${thumb}</wp:post_id>\n    <wp:post_type>${cdata('attachment')}</wp:post_type>\n    <wp:attachment_url>${cdata(p.featured)}</wp:attachment_url>\n  </item>`);
    metaRows.push(['_thumbnail_id', thumb]);
  }
  if (p.seoTitle) metaRows.push(['_aioseo_title', p.seoTitle]);
  if (p.seoDescription) metaRows.push(['_aioseo_description', p.seoDescription]);
  const type = p.kind === 'page' ? 'page' : 'post';
  xmlItems.push(`  <item>
    <title>${cdata(p.title)}</title>
    <link>${PUBLIC_SITE}/${p.slug}/</link>
    <dc:creator>${cdata(p.author)}</dc:creator>
    <content:encoded>${cdata(p.content)}</content:encoded>
    <excerpt:encoded>${cdata(p.seoDescription)}</excerpt:encoded>
    <wp:post_id>${p.wpId || ''}</wp:post_id>
    <wp:post_date>${cdata(wpDate(p.published))}</wp:post_date>
    <wp:post_modified>${cdata(wpDate(p.modified))}</wp:post_modified>
    <wp:post_name>${cdata(p.slug)}</wp:post_name>
    <wp:status>${cdata('publish')}</wp:status>
    <wp:post_type>${cdata(type)}</wp:post_type>
${p.categories.map(c => `    <category domain="category" nicename="${c.toLowerCase().replace(/[^a-z0-9]+/g, '-')}">${cdata(c)}</category>`).join('\n')}
${p.tags.map(t => `    <category domain="post_tag" nicename="${t.toLowerCase().replace(/[^a-z0-9]+/g, '-')}">${cdata(t)}</category>`).join('\n')}
${metaRows.map(([k, v]) => `    <wp:postmeta><wp:meta_key>${cdata(k)}</wp:meta_key><wp:meta_value>${cdata(v)}</wp:meta_value></wp:postmeta>`).join('\n')}
  </item>`);
  await sleep(8000); // be gentle with the Internet Archive (it rate-limits bursts)
}

const authors = [...new Set(results.map(r => r.author).filter(Boolean))];
fs.writeFileSync(out, `<?xml version="1.0" encoding="UTF-8" ?>
<!-- Generated ${new Date().toISOString()} from Internet Archive copies by scripts/wordpress/archive-to-wxr.mjs -->
<rss version="2.0" xmlns:excerpt="http://wordpress.org/export/1.2/excerpt/" xmlns:content="http://purl.org/rss/1.0/modules/content/"
  xmlns:wfw="http://wellformedweb.org/CommentAPI/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:wp="http://wordpress.org/export/1.2/">
<channel>
  <title>The Digital Librarian</title>
  <link>${PUBLIC_SITE}</link>
  <wp:wxr_version>1.2</wp:wxr_version>
${authors.map((a, i) => `  <wp:author><wp:author_id>${i + 1}</wp:author_id><wp:author_login>${cdata(a)}</wp:author_login><wp:author_display_name>${cdata(a)}</wp:author_display_name></wp:author>`).join('\n')}
${xmlItems.join('\n')}
</channel>
</rss>
`);
if (reportFile) fs.writeFileSync(reportFile, JSON.stringify(results, null, 1));
console.log(JSON.stringify({ items: items.length, parsed: results.filter(r => !r.problems?.includes('not archived (404)') && r.status !== 'unsuccessful').length, unsuccessful: results.filter(r => r.status === 'unsuccessful').length, withProblems: results.filter(r => r.problems?.length).length, file: out }, null, 1));
