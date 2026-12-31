import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { act } from 'react';
import { renderAt, flush } from '../test/render';
import { AdminBlog } from './AdminBlog';
import { AdminToaster } from './components/adminNotify';
import { dataStore } from '../lib/storage';
import { BlogPost } from '../types';

// Local (no Supabase) mode: the same toolbar and data functions, stored in the browser.

const post = (i: number, published: boolean): BlogPost => ({
  id: `00000000-0000-4000-8000-00000000000${i}`, title: `Article ${i}`, slug: `article-${i}`, excerpt: 'e', content: `<p>body ${i}</p>`,
  featured_image: '', video_url: '', category: 'Education', tags: ['t'], author_name: 'Sylvester', author_role: '', author_avatar: '',
  published, published_at: `2021-0${i}-0${i}`, reading_time: '1 min read', seo_title: `SEO ${i}`, seo_description: `Desc ${i}`,
} as BlogPost);

let unmount: (() => void) | undefined;
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('thedl_blog_posts', JSON.stringify([post(1, true), post(2, false), post(3, false), post(4, false)]));
});
afterEach(() => { unmount?.(); unmount = undefined; });

const button = (c: HTMLElement, re: RegExp) => [...c.querySelectorAll('button')].find(b => re.test((b.textContent || '').trim())) as HTMLButtonElement;
const click = async (el: HTMLElement) => { await act(async () => { el.click(); }); await flush(); };
const rows = (c: HTMLElement) => [...c.querySelectorAll('tbody tr')].map(tr => tr.textContent || '');

async function render() {
  const r = await renderAt(<><AdminBlog /><AdminToaster /></>, { path: '/admin/blog', route: '/admin/blog' });
  unmount = r.unmount;
  return r.container;
}

describe('bulk publishing (articles)', () => {
  it('filters, selects, confirms and publishes only the selected drafts, preserving everything else', async () => {
    const c = await render();
    expect(button(c, /^All \(4\)/)).toBeTruthy();
    await click(button(c, /^Drafts \(3\)/));
    expect(rows(c)).toHaveLength(3);

    await click(button(c, /^Select all \(3\)/));
    expect(c.querySelector('[data-testid=bulk-count]')?.textContent).toBe('3 selected');
    // untick one
    await click(c.querySelector('input[aria-label="Select Article 4"]') as HTMLElement);
    expect(c.querySelector('[data-testid=bulk-count]')?.textContent).toBe('2 selected');
    expect(button(c, /Unpublish selected/).disabled).toBe(true);

    await click(button(c, /^Publish selected \(2\)/));
    const dialog = c.querySelector('[role=dialog]')!;
    expect(dialog.textContent).toContain('Publish 2 articles?');
    expect([...dialog.querySelectorAll('[data-testid=bulk-confirm-list] li')].map(li => li.textContent)).toEqual(['Article 2', 'Article 3']);

    const before = JSON.parse(localStorage.getItem('thedl_blog_posts')!);
    await click(button(dialog as HTMLElement, /^Publish 2$/));
    await flush();
    const after: BlogPost[] = JSON.parse(localStorage.getItem('thedl_blog_posts')!);
    expect(after.map(p => p.published)).toEqual([true, true, true, false]);
    // Only the published flag changed
    after.forEach((p, i) => expect({ ...p, published: before[i].published }).toEqual(before[i]));
    expect(document.body.textContent).toContain('2 articles published.');
    expect(c.querySelector('[role=dialog]')).toBeNull();
  });

  it('unpublishes selected articles after confirmation, and cancelling changes nothing', async () => {
    const c = await render();
    await click(button(c, /^Published \(1\)/));
    await click(button(c, /^Select all \(1\)/));
    await click(button(c, /^Unpublish selected \(1\)/));
    await click(button(c.querySelector('[role=dialog]') as HTMLElement, /^Cancel$/));
    expect((await dataStore.getBlogPosts()).find(p => p.slug === 'article-1')?.published).toBe(true);

    await click(button(c, /^Unpublish selected \(1\)/));
    await click(button(c.querySelector('[role=dialog]') as HTMLElement, /^Unpublish 1$/));
    const a1 = (await dataStore.getBlogPosts()).find(p => p.slug === 'article-1')!;
    expect(a1.published).toBe(false);
    expect(a1.published_at).toBe('2021-01-01');
  });

  it('deselect all clears the selection', async () => {
    const c = await render();
    await click(button(c, /^Select all \(4\)/));
    expect(c.querySelector('[data-testid=bulk-count]')?.textContent).toBe('4 selected');
    await click(button(c, /^Deselect all/));
    expect(c.querySelector('[data-testid=bulk-count]')?.textContent).toBe('0 selected');
    expect(button(c, /Publish selected/).disabled).toBe(true);
  });
});
