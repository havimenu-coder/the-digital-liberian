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

describe('article lists stay light (local mode)', () => {
  it('summaries are published only, newest first, without the full text', async () => {
    const base = { ...initialBlogPosts[0], wp_post_id: undefined, original_link: undefined };
    localStorage.setItem('thedl_blog_posts', JSON.stringify([
      { ...base, id: 'a', slug: 'older', published_at: '2021-01-01', content: '<p>long text</p>' },
      { ...base, id: 'b', slug: 'newer', published_at: '2025-01-01', content: '<p>long text</p>' },
      { ...base, id: 'c', slug: 'hidden-draft', published: false, published_at: '2026-01-01' },
    ]));
    const list = await dataStore.getBlogPostSummaries();
    expect(list.map(p => p.slug)).toEqual(['newer', 'older']);
    expect(list.every(p => p.content === '')).toBe(true);
  });

  it('a single article is returned with its text only when published', async () => {
    const base = { ...initialBlogPosts[0], wp_post_id: undefined, original_link: undefined };
    localStorage.setItem('thedl_blog_posts', JSON.stringify([
      { ...base, id: 'a', slug: 'Visible-Post', content: '<p>full</p>' },
      { ...base, id: 'b', slug: 'draft-post', published: false },
    ]));
    expect((await dataStore.getPublishedBlogPostBySlug('visible-post'))?.content).toBe('<p>full</p>');
    expect(await dataStore.getPublishedBlogPostBySlug('draft-post')).toBeUndefined();
  });
});
