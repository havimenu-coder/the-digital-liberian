import { describe, it, expect, vi, beforeEach } from 'vitest';

// Fake Supabase client: records every call chain; responses are scripted per table+operation.
const db = vi.hoisted(() => ({
  calls: [] as { table: string; op: string; payload?: unknown; filters: string[]; selected: boolean }[],
  rows: {} as Record<string, unknown[]>,
  failInsert: null as null | ((row: Record<string, unknown>) => { message: string; code?: string; details?: string } | null),
  nextError: null as null | { message: string; code?: string; details?: string },
  removeError: null as null | { message: string },
  nextSelectError: null as null | { message: string },
  updateReturns: null as null | unknown[]
}));

vi.mock('../supabase', () => {
  const builder = (table: string) => {
    const call = { table, op: 'select', payload: undefined as unknown, filters: [] as string[], selected: false };
    let oneRow = false;
    const run = () => {
      db.calls.push(call);
      if (db.nextError && call.op !== 'select') { const e = db.nextError; db.nextError = null; return { data: null, error: e }; }
      if (call.op === 'insert' && db.failInsert) {
        const rows = Array.isArray(call.payload) ? call.payload : [call.payload];
        for (const r of rows) { const e = db.failInsert(r as Record<string, unknown>); if (e) return { data: null, error: e }; }
      }
      if (call.op === 'update' && call.selected && db.updateReturns) return { data: db.updateReturns, error: null };
      if (call.op === 'select' && db.nextSelectError) { const e = db.nextSelectError; db.nextSelectError = null; return { data: null, error: e }; }
      if (call.op === 'select') {
        const rows = (db.rows[table] ?? []) as Record<string, unknown>[];
        if (!oneRow) return { data: rows, error: null };
        const match = rows.filter(r => call.filters.every(f => !f.includes('=') || f.includes('!=') || String(r[f.split('=')[0]]) === f.split('=').slice(1).join('=')));
        return { data: match[0] ?? null, error: null };
      }
      return { data: null, error: null };
    };
    const b: any = {
      select: (cols?: string) => { if (call.op === 'select') { call.op = 'select'; (call as any).columns = cols; } else call.selected = true; return b; },
      insert: (p: unknown) => { call.op = 'insert'; call.payload = p; return b; },
      upsert: (p: unknown, o?: { onConflict?: string }) => { call.op = `upsert(onConflict=${o?.onConflict})`; call.payload = p; return b; },
      update: (p: unknown) => { call.op = 'update'; call.payload = p; return b; },
      delete: () => { call.op = 'delete'; return b; },
      eq: (c: string, v: unknown) => { call.filters.push(`${c}=${v}`); return b; },
      neq: (c: string, v: unknown) => { call.filters.push(`${c}!=${v}`); return b; },
      in: (c: string, v: unknown[]) => { call.filters.push(`${c} in [${v.join(',')}]`); return b; },
      order: () => b, limit: () => b, maybeSingle: () => { oneRow = true; return b; }, single: () => { call.selected = true; return b; },
      then: (res: any, rej: any) => Promise.resolve(run()).then(res, rej)
    };
    return b;
  };
  const storage = {
    from: (bucket: string) => ({
      remove: async (paths: string[]) => {
        db.calls.push({ table: `storage:${bucket}`, op: 'remove', payload: paths, filters: [], selected: false });
        return { data: [], error: db.removeError };
      }
    })
  };
  return { isSupabaseConfigured: true, supabaseUrl: 'https://proj.supabase.co', supabase: { from: (t: string) => builder(t), storage } };
});

import { dataStore, isUuid, describeDbError, mediaBucketPath } from './index';
import type { BlogPost, NavigationItem, Page } from '../../types';

const UUID = '6f1c2b0e-8a4d-4c1e-9b7a-0d2e3f4a5b6c';
const writes = () => db.calls.filter(c => c.op !== 'select');

beforeEach(() => { db.calls = []; db.rows = {}; db.failInsert = null; db.nextError = null; db.removeError = null; db.nextSelectError = null; db.updateReturns = null; });

const post = (over: Partial<BlogPost> = {}): BlogPost => ({
  id: 'post-1734', title: 'T', slug: 'my-post', excerpt: 'e', content: 'c', featured_image: '', category: 'News',
  tags: [], author_name: 'A', author_role: '', author_avatar: '', published: true, published_at: '2024-08-01', reading_time: '1 min', ...over
});

describe('saving a single item (all admin screens)', () => {
  it('matches by id, so renaming a slug updates the same row', async () => {
    await dataStore.saveService({ id: UUID, slug: 'renamed-slug', title: 'X' } as any);
    expect(writes()).toHaveLength(1);
    expect(writes()[0].op).toBe('upsert(onConflict=id)');
    expect((writes()[0].payload as any).id).toBe(UUID);
    expect((writes()[0].payload as any).slug).toBe('renamed-slug');
  });

  it('gives new items (or legacy "post-123" ids) a real UUID instead of dropping the id', async () => {
    await dataStore.saveBlogPost(post({ id: 'post-1734' }));
    const saved = writes()[0].payload as any;
    expect(isUuid(saved.id)).toBe(true);
    expect(writes()[0].op).toBe('upsert(onConflict=id)');
  });

  it('every content type saves by id (never by slug)', async () => {
    await dataStore.saveResource({ id: UUID } as any);
    await dataStore.saveEvent({ id: UUID } as any);
    await dataStore.saveInitiative({ id: UUID } as any);
    await dataStore.savePage({ id: UUID, title: 'P', slug: 'p', sections: [], published: false, created_at: '', updated_at: '' });
    expect(writes().map(w => w.op)).toEqual(Array(4).fill('upsert(onConflict=id)'));
  });

  it('explains a duplicate slug in plain language', async () => {
    db.nextError = { code: '23505', message: 'duplicate key value violates unique constraint "services_slug_key"', details: 'Key (slug)=(research) already exists.' };
    await expect(dataStore.saveService({ id: UUID, slug: 'research' } as any))
      .rejects.toThrow('Failed to save services: another service already uses this web address (slug). Choose a different slug.');
  });

  it('explains permission errors (signed out / not an admin)', () => {
    expect(describeDbError('blog_posts', { code: '42501', message: 'new row violates row-level security policy' }))
      .toMatch(/not allowed to change articles\. Sign out and sign in again/);
  });

  it('explains a duplicate slug when Supabase sends only the constraint name', () => {
    expect(describeDbError('blog_posts', { code: '23505', message: 'duplicate key value violates unique constraint "blog_posts_slug_key"' }))
      .toBe('another article already uses this web address (slug). Choose a different slug.');
    expect(describeDbError('blog_posts', { code: '23505', message: 'duplicate key value violates unique constraint "blog_posts_wp_post_id_key"' }))
      .toBe('this WordPress item has already been imported.');
  });

  it('refuses to delete an item that has no database id, instead of silently doing nothing', async () => {
    await expect(dataStore.deleteBlogPost('post-123')).rejects.toThrow(/no database id/);
    await dataStore.deleteBlogPost(UUID);
    expect(writes()[0]).toMatchObject({ op: 'delete', filters: [`id=${UUID}`] });
  });
});

describe('navigation editor', () => {
  const nav = (id: string, label: string, order: number): NavigationItem => ({ id, label, url: '/' + label.toLowerCase(), order, open_in_new_tab: false, children: [] });

  it('never empties the menu first: upserts, then deletes only removed items', async () => {
    const keep = '11111111-1111-4111-8111-111111111111', removed = '22222222-2222-4222-8222-222222222222';
    db.rows.navigation_items = [{ id: keep }, { id: removed }];
    await dataStore.updateNavigation([nav(keep, 'Home', 1), nav('nav-17349', 'New', 2)]);
    const ops = writes();
    expect(ops.map(o => o.op)).toEqual(['upsert(onConflict=id)', 'delete']);
    expect(ops[1].filters).toEqual([`id in [${removed}]`]);
    expect(db.calls.some(c => c.filters.some(f => f.startsWith('id!=')))).toBe(false);
    const rows = ops[0].payload as any[];
    expect(rows[0]).toMatchObject({ id: keep, display_order: 1 });
    expect(isUuid(rows[1].id)).toBe(true);
  });

  it('writes only new or edited items, so untouched menu items are not modified', async () => {
    const a = '33333333-3333-4333-8333-333333333333', b = '44444444-4444-4444-8444-444444444444';
    const saved = (id: string, label: string, order: number) =>
      ({ id, label, url: '/' + label.toLowerCase(), display_order: order, open_in_new_tab: false, children: [] });
    db.rows.navigation_items = [saved(a, 'Home', 1), saved(b, 'Blog', 2)];

    await dataStore.updateNavigation([nav(a, 'Home', 1), nav(b, 'Blog', 2)]);
    expect(writes()).toEqual([]); // nothing changed, nothing written

    await dataStore.updateNavigation([nav(a, 'Home', 1), nav(b, 'Blog', 2), nav('new', 'Test', 3)]);
    const rows = writes()[0].payload as any[];
    expect(writes().map(w => w.op)).toEqual(['upsert(onConflict=id)']);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ label: 'Test', display_order: 3 });
  });

  it('the admin menu editor gets an error, not the built-in menu, when loading fails', async () => {
    db.rows.navigation_items = [{ id: UUID, label: 'Home', display_order: 1 }];
    expect((await dataStore.getNavigationForAdmin())[0]).toMatchObject({ label: 'Home', order: 1 });
    db.nextSelectError = { message: 'network down' };
    await expect(dataStore.getNavigationForAdmin()).rejects.toThrow(/Failed to load navigation_items/);
  });

  it('numbers items by position, so adding, moving up and removing a test link restores the original rows', async () => {
    const ids = ['a1', 'a2', 'a3'].map((_, i) => `5555555${i}-5555-4555-8555-555555555555`);
    const saved = ids.map((id, i) => ({ id, label: `L${i + 1}`, url: `/l${i + 1}`, display_order: i + 1, open_in_new_tab: false, children: [] }));
    db.rows.navigation_items = saved;
    // the editor renumbered the items to 2..4 after the test link was moved to the top and removed
    await dataStore.updateNavigation(saved.map((r, i) => nav(r.id, r.label, i + 2)));
    expect(writes()).toEqual([]); // positions 1..3 equal the stored rows: nothing to write
  });

  it('keeps the existing menu if saving fails (no delete is attempted)', async () => {
    db.rows.navigation_items = [{ id: UUID }];
    db.nextError = { message: 'network down' };
    await expect(dataStore.updateNavigation([nav(UUID, 'Home', 1)])).rejects.toThrow(/Failed to save navigation_items/);
    expect(writes().some(w => w.op === 'delete')).toBe(false);
  });
});

describe('WordPress imports (no whole-table re-save, duplicates prevented)', () => {
  const existing = [{ id: UUID, title: 'Old', slug: 'old-post', wp_post_id: '42', original_link: 'https://thedigital-librarian.com/old-post/' }];

  it('inserts only new posts and skips duplicates by WordPress id, link or slug', async () => {
    db.rows.blog_posts = existing;
    const res = await dataStore.saveBlogPostsBatch([
      post({ title: 'Same wp id', slug: 'different', wp_post_id: 42 }),
      post({ title: 'Same link', slug: 'x', original_link: 'https://thedigital-librarian.com/old-post/' }),
      post({ title: 'Same slug', slug: 'OLD-POST' }),
      post({ title: 'Brand new', slug: 'brand-new', wp_post_id: '99' })
    ]);
    expect(res).toEqual({ added: 1, updated: 0, skipped: 3, failed: [] });
    expect(writes()).toHaveLength(1);
    expect(writes()[0].op).toBe('insert');
    expect((writes()[0].payload as any[]).map(r => r.title)).toEqual(['Brand new']);
    expect(isUuid((writes()[0].payload as any[])[0].id)).toBe(true);
  });

  it('imports a post that appears twice in the same file only once', async () => {
    const res = await dataStore.saveBlogPostsBatch([post({ slug: 'a', wp_post_id: '7' }), post({ slug: 'a-copy', wp_post_id: '7' })]);
    expect(res.added).toBe(1);
    expect(res.skipped).toBe(1);
  });

  it('with overwrite on, updates the matched row in place (same id), never inserting a copy', async () => {
    db.rows.blog_posts = existing;
    const res = await dataStore.saveBlogPostsBatch([post({ title: 'New title', slug: 'old-post', wp_post_id: '42' })], true);
    expect(res).toEqual({ added: 0, updated: 1, skipped: 0, failed: [] });
    expect(writes()).toHaveLength(1);
    expect(writes()[0]).toMatchObject({ op: 'update', filters: [`id=${UUID}`] });
    expect((writes()[0].payload as any).id).toBeUndefined();
    expect((writes()[0].payload as any).title).toBe('New title');
  });

  it('reports the one bad item by title and still imports the rest', async () => {
    db.failInsert = row => (row.slug === 'bad' ? { code: '23502', message: 'null value in column "content" violates not-null constraint' } : null);
    const progress: number[] = [];
    const res = await dataStore.saveBlogPostsBatch(
      [post({ title: 'Good 1', slug: 'g1' }), post({ title: 'Broken', slug: 'bad' }), post({ title: 'Good 2', slug: 'g2' })],
      false, done => progress.push(done));
    expect(res.added).toBe(2);
    expect(res.failed).toEqual([{ title: 'Broken', error: 'a required field is empty (content).' }]);
    expect(progress).toEqual([1, 2, 3]);
  });

  it('never re-saves the whole table (only the imported rows are written)', async () => {
    db.rows.blog_posts = Array.from({ length: 50 }, (_, i) => ({ id: `0000000${i % 10}-0000-4000-8000-000000000000`, title: 't', slug: `s${i}` }));
    await dataStore.saveBlogPostsBatch([post({ slug: 'only-new' })]);
    expect((writes()[0].payload as any[])).toHaveLength(1);
  });

  it('pages: same rules; a page with the same title but different slug is NOT a duplicate', async () => {
    db.rows.pages = [{ id: UUID, title: 'About', slug: 'about-us', wp_page_id: '5' }];
    const page = (o: Partial<Page>): Page => ({ id: 'wp-page-1', title: 'About', slug: 'about', sections: [], published: false, created_at: '', updated_at: '', ...o });
    const res = await dataStore.savePagesBatch([page({ slug: 'about', wp_page_id: '6' }), page({ slug: 'x', wp_page_id: '5' })]);
    expect(res).toEqual({ added: 1, updated: 0, skipped: 1, failed: [] });
  });
});

describe('public form submissions', () => {
  it('insert only - never asks for the row back (visitors may not read submissions)', async () => {
    const saved = await dataStore.saveSubmission({ form_type: 'contact', data: { name: 'A' } });
    expect(writes()).toHaveLength(1);
    expect(writes()[0]).toMatchObject({ op: 'insert', selected: false });
    expect((writes()[0].payload as any).status).toBe('new');
    expect(isUuid(saved.id)).toBe(true);
  });
});

describe('media library delete', () => {
  const SUPA = 'https://proj.supabase.co';
  const fileUrl = `${SUPA}/storage/v1/object/public/media/wp-media/2021/05/my%20file.png`;

  it('removes the stored file before deleting the entry, so its public URL stops working', async () => {
    db.rows.media_items = [{ id: UUID, file_url: fileUrl }];
    await dataStore.deleteMediaItem(UUID);
    expect(writes().map(w => [w.table, w.op, w.payload])).toEqual([
      ['storage:media', 'remove', ['wp-media/2021/05/my file.png']],
      ['media_items', 'delete', undefined],
    ]);
  });

  it('keeps the entry when the file cannot be removed', async () => {
    db.rows.media_items = [{ id: UUID, file_url: fileUrl }];
    db.removeError = { message: 'permission denied' };
    await expect(dataStore.deleteMediaItem(UUID)).rejects.toThrow(/Failed to delete the stored file/);
    expect(writes().some(w => w.op === 'delete')).toBe(false);
  });

  it('never touches storage for files hosted elsewhere', async () => {
    db.rows.media_items = [{ id: UUID, file_url: 'https://slyvester.havischools.com/wp-content/uploads/a.png' }];
    await dataStore.deleteMediaItem(UUID);
    expect(writes().map(w => w.op)).toEqual(['delete']);
    expect(mediaBucketPath(`${SUPA}/storage/v1/object/public/other/a.png`)).toBeNull();
    expect(mediaBucketPath(`${SUPA}/storage/v1/object/public/media/..%2Fx`)).toBeNull();
  });
});

describe('article lists (Supabase)', () => {
  it('request published rows only and never the full text', async () => {
    db.rows.blog_posts = [];
    await dataStore.getBlogPostSummaries();
    await dataStore.getPublishedBlogPostBySlug('Some-Slug');
    const reads = db.calls.filter(c => c.table === 'blog_posts');
    expect(reads[0].filters).toContain('published=true');
    expect((reads[0] as any).columns).not.toMatch(/(^|,)content(,|$)/);
    expect((reads[0] as any).columns).toMatch(/title/);
    expect(reads[1].filters).toEqual(expect.arrayContaining(['published=true', 'slug=some-slug']));
  });
});

describe('bulk publishing', () => {
  const A = '11111111-aaaa-4aaa-8aaa-111111111111', B = '22222222-bbbb-4bbb-8bbb-222222222222';

  it('changes only the published flag, in one update for all selected ids', async () => {
    db.rows.blog_posts = [{ id: A }, { id: B }];
    db.updateReturns = [{ id: A }, { id: B }];
    const res = await dataStore.setBlogPostsPublished([A, B, A], true);
    expect(res).toEqual({ requested: 2, updated: 2 });
    const w = writes();
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ table: 'blog_posts', op: 'update', payload: { published: true } });
    expect(Object.keys(w[0].payload as object)).toEqual(['published']);
    expect(w[0].filters).toEqual([`id in [${A},${B}]`]);
  });

  it('reports a clear error when nothing changed (e.g. not an administrator)', async () => {
    db.updateReturns = [];
    await expect(dataStore.setPagesPublished([A], true)).rejects.toThrow(/nothing was changed.*administrator/);
  });

  it('reports partial updates', async () => {
    db.updateReturns = [{ id: A }];
    await expect(dataStore.setBlogPostsPublished([A, B], false)).rejects.toThrow(/Only 1 of 2 articles were unpublished/);
  });

  it('refuses ids that are not database ids', async () => {
    await expect(dataStore.setBlogPostsPublished(['post-1'], true)).rejects.toThrow(/no database id/);
    expect(writes()).toEqual([]);
  });

  it('does nothing for an empty selection', async () => {
    expect(await dataStore.setBlogPostsPublished([], true)).toEqual({ requested: 0, updated: 0 });
    expect(writes()).toEqual([]);
  });
});
