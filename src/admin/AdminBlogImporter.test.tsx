import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { act } from 'react';
import { renderAt, flush } from '../test/render';
import { wxr, wxrItem } from '../test/wxrFixture';
import { AdminBlogImporter } from './AdminBlogImporter';
import { dataStore } from '../lib/storage';

// Local (no Supabase) mode: the importer saves to browser storage, media copy is unavailable.

const exportFile = wxr([
  wxrItem({ id: '501', title: 'Live Article', slug: 'live-article', cats: ['Research', 'Libraries'], tags: ['Data'] }),
  wxrItem({ id: '502', title: 'Unfinished Draft', slug: 'unfinished-draft', status: 'draft', creator: 'guest1' }),
  wxrItem({ id: '503', title: 'Deleted', slug: 'deleted', status: 'trash' }),
].join(''));

let unmount: (() => void) | undefined;
beforeEach(() => localStorage.clear());
afterEach(() => { unmount?.(); unmount = undefined; });

const waitFor = async (check: () => boolean, what: string) => {
  for (let i = 0; i < 100; i++) {
    if (check()) return;
    await flush();
  }
  throw new Error(`Timed out waiting for ${what}`);
};

const button = (c: HTMLElement, text: RegExp) =>
  [...c.querySelectorAll('button')].find(b => text.test(b.textContent || '')) as HTMLButtonElement;

async function loadAndAnalyse(c: HTMLElement) {
  const input = c.querySelector('input[type=file]') as HTMLInputElement;
  const file = new File([exportFile], 'export.xml', { type: 'text/xml' });
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  await waitFor(() => Boolean(button(c, /Analyze XML/)), 'the Analyze button');
  await new Promise(r => setTimeout(r, 50)); // FileReader
  await act(async () => { button(c, /Analyze XML/).click(); });
  await waitFor(() => c.querySelectorAll('tbody tr').length >= 2, 'the preview table');
}

describe('AdminBlogImporter (local mode)', () => {
  it('previews posts with their WordPress status and leaves out trashed items', async () => {
    const r = await renderAt(<AdminBlogImporter />, { path: '/admin/blog-importer', route: '/admin/blog-importer' });
    unmount = r.unmount;
    await loadAndAnalyse(r.container);

    const rows = [...r.container.querySelectorAll('tbody tr')].map(tr => tr.textContent || '');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain('Live Article');
    expect(rows[0]).toContain('Will Publish');
    expect(rows[0]).toContain('+1'); // second category shown
    expect(rows[1]).toContain('Unfinished Draft');
    expect(rows[1]).toContain('Draft');
    expect(r.container.textContent).toContain('1 of 2 posts will be visible on the live site after import.');
    expect((r.container.querySelector('input[type=checkbox][disabled]') as HTMLInputElement)).toBeTruthy(); // media copy needs Supabase
  });

  it('imports with WordPress status, then skips the same posts on a second import', async () => {
    const r = await renderAt(<AdminBlogImporter />, { path: '/admin/blog-importer', route: '/admin/blog-importer' });
    unmount = r.unmount;
    const before = (await dataStore.getBlogPostsForImport()).length;

    await loadAndAnalyse(r.container);
    await act(async () => { button(r.container, /Import 2 Selected Posts/).click(); });
    await waitFor(() => /Import Process Completed|Import Failed/.test(r.container.textContent || ''), 'the import summary');
    expect(r.container.textContent).toContain('Import Process Completed');

    const posts = await dataStore.getBlogPostsForImport();
    expect(posts.length).toBe(before + 2);
    const live = posts.find(p => p.wp_post_id === '501')!;
    const draft = posts.find(p => p.wp_post_id === '502')!;
    expect(live).toMatchObject({ title: 'Live Article', published: true, category: 'Research', tags: ['Data', 'Libraries'], author_name: 'Sylvester I. Ebhonu', featured_image: '' });
    expect(draft).toMatchObject({ published: false, author_name: 'Ada Guest' });
    expect(live.id).toMatch(/^[0-9a-f-]{36}$/);

    // Second run of the same file: both detected as duplicates, nothing new saved.
    await act(async () => { button(r.container, /Import Another XML File/).click(); });
    await loadAndAnalyse(r.container);
    expect([...r.container.querySelectorAll('tbody tr')].every(tr => tr.textContent!.includes('Duplicate'))).toBe(true);
    expect(button(r.container, /Import 0 Selected Posts/).disabled).toBe(true);
    expect((await dataStore.getBlogPostsForImport()).length).toBe(before + 2);
  });

  it('can import everything as drafts', async () => {
    const r = await renderAt(<AdminBlogImporter />, { path: '/admin/blog-importer', route: '/admin/blog-importer' });
    unmount = r.unmount;
    await loadAndAnalyse(r.container);
    const select = r.container.querySelector('#wp-status-mode') as HTMLSelectElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!;
      setter.call(select, 'draft');
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(r.container.textContent).toContain('0 of 2 posts will be visible');
    await act(async () => { button(r.container, /Import 2 Selected Posts/).click(); });
    await waitFor(() => /Import Process Completed/.test(r.container.textContent || ''), 'the import summary');
    expect(r.container.textContent).toContain('saved as drafts');
    const imported = (await dataStore.getBlogPostsForImport()).filter(p => p.wp_post_id === '501' || p.wp_post_id === '502');
    expect(imported.map(p => p.published)).toEqual([false, false]);
  });
});
