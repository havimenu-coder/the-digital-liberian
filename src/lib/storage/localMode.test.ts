import { describe, it, expect, beforeEach } from 'vitest';
import { dataStore } from './index';
import { initialBlogPosts } from '../seedData';

// Tests run without Supabase settings, so dataStore uses browser storage (local mode).

beforeEach(() => localStorage.clear());

describe('local mode', () => {
  it('never changes the built-in content arrays when saving or importing', async () => {
    const before = initialBlogPosts.length;
    const base = { ...initialBlogPosts[0], wp_post_id: undefined, original_link: undefined };
    await dataStore.saveBlogPost({ ...base, id: '', slug: 'local-copy-test', title: 'Local copy test' } as any);
    const res = await dataStore.saveBlogPostsBatch([{ ...base, slug: 'local-import-test', title: 'Local import', wp_post_id: '9001' } as any]);
    expect(res.added).toBe(1);
    expect(initialBlogPosts.length).toBe(before);
    const all = await dataStore.getBlogPosts();
    expect(all.length).toBe(before + 2);
    expect(all.map(p => p.slug)).toEqual(expect.arrayContaining(['local-copy-test', 'local-import-test', initialBlogPosts[0].slug]));
  });
});
