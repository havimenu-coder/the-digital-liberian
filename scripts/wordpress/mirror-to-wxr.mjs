#!/usr/bin/env node
/**
 * Builds a WordPress export file (WXR 1.2) from the public REST API of the old
 * WordPress site, so the original articles can be imported with the admin's
 * WordPress importer (duplicate protection, drafts, image recovery included).
 *
 * Read-only: it only GETs public data from the old site and writes one local file.
 *
 *   node scripts/wordpress/mirror-to-wxr.mjs --out <file.xml> [--pages slug1,slug2] [--no-posts] [--content-from target=source] [--include-placeholders]
 *
 * Preserved per item: title, slug, publication date, status, author display name,
 * categories, tags, excerpt, full content, featured image, original public URL
 * (https://thedigital-librarian.com/<slug>/) and the All in One SEO title/description.
 * WordPress placeholder posts (theme demos, "Hello world", empty posts) are left out.
 */
import fs from 'node:fs';

const SOURCE = 'https://slyvester.havischools.com';
const PUBLIC_SITE = 'https://thedigital-librarian.com';

/** Theme demo posts (identical placeholder text), the default first post and an empty post. */
export const PLACEHOLDER_POST_SLUGS = [
  'amazing-natural-light-portraits-in-a-garage', 'best-domain-name-for-student-ever',
  'cloud-hosting-growing-faster-ever', 'design-nation-publishes-20-makers-20-objects',
  'furniture-company-appoints-retail-heavyweight', 'how-to-increase-your-roi-through-scientific-sem',
  'how-to-shoot-photos-that-demand-attention', 'image-post', 'link-post', 'post-02', 'post-with-quote',
  'reshaped-leadership-team-to-emerge-shop-buyout', 'share-your-images-be-featured', 'standart-post',
  'twice-profit-than-before-you-ever-got', 'hello-world', 'event',
];

const args = process.argv.slice(2);
const arg = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const out = arg('--out');
const pageSlugs = (arg('--pages') || '').split(',').map(s => s.trim()).filter(Boolean);
const includePlaceholders = args.includes('--include-placeholders');
const noPosts = args.includes('--no-posts');
// --content-from target=source[,target2=source2]: export page `target` (its address, title,
// date, SEO) with the body of page `source` - used where the original page's download links
// are broken but a duplicate page links to the same files that still exist.
const contentFrom = Object.fromEntries((arg('--content-from') || '').split(',').filter(Boolean).map(x => x.split('=')));
if (!out) {
  console.error('Usage: node scripts/wordpress/mirror-to-wxr.mjs --out <file.xml> [--pages slug1,slug2]');
  process.exit(1);
}

async function getAll(kind) {
  const items = [];
  for (let page = 1; page < 20; page++) {
    const res = await fetch(`${SOURCE}/wp-json/wp/v2/${kind}?per_page=20&page=${page}&_embed=1`);
    if (res.status === 400) break; // past the last page
    if (!res.ok) throw new Error(`${kind} page ${page}: HTTP ${res.status}`);
    const batch = await res.json();
    items.push(...batch);
    if (batch.length < 20) break;
  }
  return items;
}

const cdata = v => `<![CDATA[${String(v ?? '').replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;
const decode = s => String(s ?? '')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
const stripTags = s => decode(String(s ?? '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const wpDate = iso => String(iso ?? '').replace('T', ' ').slice(0, 19);

function terms(item, taxonomy) {
  return (item._embedded?.['wp:term'] ?? []).flat().filter(t => t.taxonomy === taxonomy)
    .map(t => ({ name: decode(t.name), slug: t.slug }));
}

function seo(item) {
  const head = item.aioseo_head_json && typeof item.aioseo_head_json === 'object' ? item.aioseo_head_json : {};
  return { title: decode(head.title || ''), description: decode(head.description || '') };
}

let attachmentId = 900000000;
function toItems(item, postType) {
  const xml = [];
  const featured = item._embedded?.['wp:featuredmedia']?.[0]?.source_url;
  let thumbId = null;
  if (featured) {
    thumbId = ++attachmentId;
    xml.push(`  <item>
    <title>${cdata(featured.split('/').pop())}</title>
    <wp:post_id>${thumbId}</wp:post_id>
    <wp:post_type>${cdata('attachment')}</wp:post_type>
    <wp:attachment_url>${cdata(featured)}</wp:attachment_url>
  </item>`);
  }
  const author = item.rttpg_author?.display_name || item._embedded?.author?.[0]?.name || '';
  const { title: seoTitle, description: seoDescription } = seo(item);
  const meta = [];
  if (thumbId) meta.push(['_thumbnail_id', thumbId]);
  if (seoTitle) meta.push(['_aioseo_title', seoTitle]);
  if (seoDescription) meta.push(['_aioseo_description', seoDescription]);
  xml.push(`  <item>
    <title>${cdata(decode(item.title?.rendered))}</title>
    <link>${PUBLIC_SITE}/${item.slug}/</link>
    <dc:creator>${cdata(author)}</dc:creator>
    <content:encoded>${cdata(item.content?.rendered)}</content:encoded>
    <excerpt:encoded>${cdata(stripTags(item.excerpt?.rendered))}</excerpt:encoded>
    <wp:post_id>${item.id}</wp:post_id>
    <wp:post_date>${cdata(wpDate(item.date))}</wp:post_date>
    <wp:post_modified>${cdata(wpDate(item.modified))}</wp:post_modified>
    <wp:post_name>${cdata(item.slug)}</wp:post_name>
    <wp:status>${cdata(item.status)}</wp:status>
    <wp:post_type>${cdata(postType)}</wp:post_type>
${terms(item, 'category').map(t => `    <category domain="category" nicename="${t.slug}">${cdata(t.name)}</category>`).join('\n')}
${terms(item, 'post_tag').map(t => `    <category domain="post_tag" nicename="${t.slug}">${cdata(t.name)}</category>`).join('\n')}
${meta.map(([k, v]) => `    <wp:postmeta><wp:meta_key>${cdata(k)}</wp:meta_key><wp:meta_value>${cdata(v)}</wp:meta_value></wp:postmeta>`).join('\n')}
  </item>`);
  return xml.join('\n');
}

const posts = (await getAll('posts')).filter(p => p.status === 'publish');
const keptPosts = noPosts ? [] : posts.filter(p => includePlaceholders || !PLACEHOLDER_POST_SLUGS.includes(p.slug));
const allPages = pageSlugs.length ? await getAll('pages') : [];
const pages = allPages.filter(p => pageSlugs.includes(p.slug)).map(p => {
  const source = contentFrom[p.slug] && allPages.find(x => x.slug === contentFrom[p.slug]);
  return source ? { ...p, content: source.content } : p;
});
const missingPages = pageSlugs.filter(s => !pages.some(p => p.slug === s));

const authors = [...new Set(keptPosts.concat(pages).map(p => p.rttpg_author?.display_name).filter(Boolean))];
const wxr = `<?xml version="1.0" encoding="UTF-8" ?>
<!-- Generated ${new Date().toISOString()} from ${SOURCE}/wp-json by scripts/wordpress/mirror-to-wxr.mjs -->
<rss version="2.0"
  xmlns:excerpt="http://wordpress.org/export/1.2/excerpt/"
  xmlns:content="http://purl.org/rss/1.0/modules/content/"
  xmlns:wfw="http://wellformedweb.org/CommentAPI/"
  xmlns:dc="http://purl.org/dc/elements/1.1/"
  xmlns:wp="http://wordpress.org/export/1.2/">
<channel>
  <title>The Digital Librarian</title>
  <link>${PUBLIC_SITE}</link>
  <wp:wxr_version>1.2</wp:wxr_version>
${authors.map((a, i) => `  <wp:author><wp:author_id>${i + 1}</wp:author_id><wp:author_login>${cdata(a)}</wp:author_login><wp:author_display_name>${cdata(a)}</wp:author_display_name></wp:author>`).join('\n')}
${keptPosts.map(p => toItems(p, 'post')).join('\n')}
${pages.map(p => toItems(p, 'page')).join('\n')}
</channel>
</rss>
`;
fs.writeFileSync(out, wxr);
console.log(JSON.stringify({
  source: SOURCE,
  postsOnSource: posts.length,
  postsExported: keptPosts.length,
  placeholdersLeftOut: posts.length - keptPosts.length,
  pagesExported: pages.map(p => p.slug),
  pagesNotFound: missingPages,
  file: out,
  bytes: Buffer.byteLength(wxr),
}, null, 1));
