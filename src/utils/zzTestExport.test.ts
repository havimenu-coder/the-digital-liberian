import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { parseWordPressWxr, convertWxrPostToBlogPost } from './wordpressXmlParser';
import { collectMediaUrls, mediaKey } from '../lib/wpMediaImport';

// Checks the sample file used for the controlled production test.
const xml = fs.readFileSync(path.resolve(__dirname, '../../docs/cms/testing/zz-test-p2-wordpress-export.xml'), 'utf8');

describe('Phase 2 test export file', () => {
  const result = parseWordPressWxr(xml);

  it('contains exactly 3 clearly marked test posts', () => {
    expect(result.posts).toHaveLength(3);
    for (const p of result.posts) {
      expect(p.title.startsWith('ZZ TEST Phase 2')).toBe(true);
      expect(p.slug.startsWith('zz-test-p2-')).toBe(true);
    }
  });

  it('imports as drafts in "all drafts" mode', () => {
    expect(result.posts.map(p => convertWxrPostToBlogPost(p, 'draft').published)).toEqual([false, false, false]);
  });

  it('references 3 distinct images (one shared by two posts)', () => {
    const urls = result.posts.flatMap(p => collectMediaUrls(p));
    expect(urls).toHaveLength(4);
    expect(new Set(urls.map(mediaKey)).size).toBe(3);
  });
});
