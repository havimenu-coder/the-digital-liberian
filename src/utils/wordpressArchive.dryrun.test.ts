import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { parseWordPressWxr, convertWxrPostToBlogPost } from './wordpressXmlParser';
import { collectMediaUrls, mediaKey } from '../lib/wpMediaImport';

/**
 * Dry run of a real WordPress archive through the importer's own parsing and conversion
 * (no database). Runs only when WXR_DRYRUN points to an export file; writes a JSON report
 * to WXR_DRYRUN_REPORT. Used to review the archive before any import.
 */
const file = process.env.WXR_DRYRUN;

describe.skipIf(!file)('WordPress archive dry run', () => {
  it('parses every article and reports what would be imported', () => {
    const xml = fs.readFileSync(file!, 'utf8');
    const result = parseWordPressWxr(xml);
    const items = result.posts.map(p => {
      const post = convertWxrPostToBlogPost(p, 'draft');
      const media = collectMediaUrls(post);
      return {
        wp_id: p.wp_id,
        slug: post.slug,
        title: post.title,
        date: post.published_at,
        author: post.author_name,
        category: post.category,
        tags: post.tags.length,
        seo_title: post.seo_title,
        seo_description_chars: (post.seo_description || '').length,
        featured_image: post.featured_image ? post.featured_image.split('/').pop() : '',
        media,
        words: p.word_count,
        content_chars: post.content.length,
        has_script_or_style: /<(script|style)\b/i.test(post.content),
        original_link: post.original_link,
      };
    });
    const allMedia = items.flatMap(i => i.media);
    const report = {
      posts: items.length,
      excluded: result.excludedCount ?? 0,
      categories: result.categoriesSummary,
      unique_media: new Set(allMedia.map(mediaKey)).size,
      duplicate_slugs: items.map(i => i.slug).filter((s, i, a) => a.indexOf(s) !== i),
      items,
    };
    if (process.env.WXR_DRYRUN_REPORT) fs.writeFileSync(process.env.WXR_DRYRUN_REPORT, JSON.stringify(report, null, 1));
    expect(report.duplicate_slugs).toEqual([]);
    expect(items.every(i => !i.has_script_or_style)).toBe(true);
  });
});
