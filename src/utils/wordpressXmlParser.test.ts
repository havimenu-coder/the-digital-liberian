import { describe, it, expect } from 'vitest';
import {
  parseWordPressWxr,
  parseWordPressWxrPages,
  convertWxrPostToBlogPost,
  convertWxrPageToSitePage,
} from './wordpressXmlParser';
import { BlogPost } from '../types';
import { wxr, wxrItem as item } from '../test/wxrFixture';

const sample = wxr([
  item({ id: '10', title: 'Published &amp; Featured', slug: 'published-featured', cats: ['Libraries', 'Leadership'], tags: ['AI', 'Leadership'], thumb: '99' }),
  item({ id: '11', title: 'A Draft', slug: 'a-draft', status: 'draft', creator: 'guest1', cats: [] }),
  item({ id: '12', title: 'Binned', slug: 'binned', status: 'trash' }),
  item({ id: '13', title: 'Autosave', status: 'auto-draft' }),
  item({ id: '14', title: 'No Image', slug: 'no-image', date: '2020-01-01 00:15:00', content: '<p>Plain</p>' }),
  item({ id: '15', title: 'A Draft', slug: 'a-draft-2' }),
  item({ id: '20', title: 'About', slug: 'about', type: 'page', status: 'publish' }),
].join(''));

describe('parseWordPressWxr', () => {
  const result = parseWordPressWxr(sample);
  const byId = (id: string) => result.posts.find(p => p.wp_id === id)!;

  it('leaves out trashed and auto-draft items', () => {
    expect(result.posts.map(p => p.wp_id)).toEqual(['10', '11', '14', '15']);
    expect(result.excludedCount).toBe(2);
  });

  it('keeps titles, statuses, all categories and tags', () => {
    const p = byId('10');
    expect(p.title).toBe('Published & Featured');
    expect(p.status).toBe('publish');
    expect(p.categories).toEqual(['Libraries', 'Leadership']);
    expect(p.tags).toEqual(['AI', 'Leadership']);
    expect(byId('11').status).toBe('draft');
    expect(byId('11').categories).toEqual(['General']);
  });

  it('uses author display names instead of login names', () => {
    expect(byId('10').author).toBe('Sylvester I. Ebhonu');
    expect(byId('11').author).toBe('Ada Guest');
  });

  it('keeps the WordPress publication date without a time-zone shift', () => {
    expect(byId('10').date).toBe('2021-03-04');
    expect(byId('14').date).toBe('2020-01-01');
  });

  it('keeps the real featured image and never substitutes a stock photo', () => {
    expect(byId('10').featured_image).toBe('https://www.thedigital-librarian.com/wp-content/uploads/2021/03/a.png');
    expect(byId('14').featured_image).toBe('');
    expect(byId('14').has_featured_image).toBe(false);
  });

  it('does not treat posts with the same title as duplicates', () => {
    const existing = [{ id: 'x', title: 'A Draft', slug: 'something-else' } as BlogPost];
    const r = parseWordPressWxr(sample, existing);
    expect(r.posts.filter(p => p.is_duplicate)).toEqual([]);
  });

  it('detects duplicates by WordPress id, slug or original link', () => {
    const existing = [
      { id: 'a', title: 'x', slug: 'zzz', wp_post_id: '10' },
      { id: 'b', title: 'y', slug: 'A-DRAFT' },
      { id: 'c', title: 'z', slug: 'qqq', original_link: 'https://www.thedigital-librarian.com/NO-IMAGE/' },
    ] as BlogPost[];
    const r = parseWordPressWxr(sample, existing);
    expect(r.posts.filter(p => p.is_duplicate).map(p => [p.wp_id, p.matched_existing_id])).toEqual([
      ['10', 'a'], ['11', 'b'], ['14', 'c'],
    ]);
  });
});

describe('convertWxrPostToBlogPost', () => {
  const result = parseWordPressWxr(sample);
  const post = (id: string) => result.posts.find(p => p.wp_id === id)!;

  it('keeps WordPress status by default and honours the chosen mode', () => {
    expect(convertWxrPostToBlogPost(post('10')).published).toBe(true);
    expect(convertWxrPostToBlogPost(post('11')).published).toBe(false);
    expect(convertWxrPostToBlogPost(post('10'), 'draft').published).toBe(false);
    expect(convertWxrPostToBlogPost(post('11'), 'published').published).toBe(true);
  });

  it('stores extra categories as tags without duplicates, and does not invent tags', () => {
    const b = convertWxrPostToBlogPost(post('10'));
    expect(b.category).toBe('Libraries');
    expect(b.tags).toEqual(['AI', 'Leadership']);
    expect(convertWxrPostToBlogPost(post('14')).tags).toEqual([]);
  });

  it('uses a database id and keeps the WordPress references', () => {
    const b = convertWxrPostToBlogPost(post('10'));
    expect(b.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(b.wp_post_id).toBe('10');
    expect(b.original_link).toBe('https://www.thedigital-librarian.com/published-featured/');
    expect(b.published_at).toBe('2021-03-04');
  });

  it('only gives the founder portrait to the founder', () => {
    expect(convertWxrPostToBlogPost(post('10')).author_avatar).toBe('/images/sylvester-portrait.png');
    const guest = convertWxrPostToBlogPost(post('11'));
    expect(guest.author_name).toBe('Ada Guest');
    expect(guest.author_avatar).toBe('');
    expect(guest.author_role).toBe('');
  });
});

describe('pages', () => {
  it('imports pages as drafts by default, or keeps WordPress status on request', () => {
    const r = parseWordPressWxrPages(sample);
    expect(r.pages.map(p => p.wp_id)).toEqual(['20']);
    const page = r.pages[0];
    expect(convertWxrPageToSitePage(page).published).toBe(false);
    expect(convertWxrPageToSitePage(page, 'wordpress').published).toBe(true);
    expect(convertWxrPageToSitePage(page).id).toMatch(/^[0-9a-f-]{36}$/);
    expect(page.featured_image).toBe('');
  });
});
