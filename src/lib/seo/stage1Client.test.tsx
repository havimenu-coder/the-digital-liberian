import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { flush } from '../../test/render';
import { RouteMeta, useDocumentMeta } from './documentMeta';
import { normalizeRedirectSource, dataStore } from '../storage';
import { BlogListPage } from '../../pages/BlogListPage';
import { SafeHtml } from '../../components/common/SafeHtml';
import { BlogPost } from '../../types';

let cleanup: (() => void) | undefined;
afterEach(() => { cleanup?.(); cleanup = undefined; });
beforeEach(() => localStorage.clear());

async function render(ui: React.ReactElement, route = '/') {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => { root.render(<MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>); });
  await flush();
  cleanup = () => { act(() => root.unmount()); container.remove(); };
  return container;
}

const headValue = (sel: string, attr: string) => document.head.querySelector(sel)?.getAttribute(attr);

describe('page metadata in the browser', () => {
  it('fixed pages get their own title, description and canonical link', async () => {
    await render(<RouteMeta />, '/contact');
    expect(document.title).toBe('Contact | The Digital Librarian');
    expect(headValue('link[rel="canonical"]', 'href')).toBe('https://www.thedigital-librarian.com/contact');
    expect(headValue('meta[name="description"]', 'content')).toMatch(/Book a consultation/);
    expect(headValue('meta[name="robots"]', 'content')).toBe('index, follow');
  });

  it('pages can mark themselves as not indexable (e.g. not found)', async () => {
    const NotFound = () => { useDocumentMeta({ title: 'Page Not Found | The Digital Librarian', index: false }); return null; };
    await render(<NotFound />);
    expect(document.title).toBe('Page Not Found | The Digital Librarian');
    expect(headValue('meta[name="robots"]', 'content')).toBe('noindex, follow');
  });
});

describe('redirect addresses', () => {
  it('normalises pasted old addresses', () => {
    expect(normalizeRedirectSource('https://thedigital-librarian.com/LSA/')).toBe('/lsa');
    expect(normalizeRedirectSource('https://www.thedigital-librarian.com/category/education/library/?x=1')).toBe('/category/education/library');
    expect(normalizeRedirectSource('/Old%20Page/')).toBe(''); // spaces are not valid in an address
    expect(normalizeRedirectSource('/contact-us/')).toBe('/contact-us');
    expect(normalizeRedirectSource('//evil.example')).toBe('');
    expect(normalizeRedirectSource('https://other-site.com/a')).toBe('');
    expect(normalizeRedirectSource('/admin/blog')).toBe('');
    expect(normalizeRedirectSource('')).toBe('');
  });

  it('refuses unsafe or looping redirects before saving', async () => {
    const base = { id: crypto.randomUUID(), status_code: 301 as const, is_active: true };
    await expect(dataStore.saveRedirect({ ...base, source_path: '/a', target: '//evil.example' })).rejects.toThrow(/site path/);
    await expect(dataStore.saveRedirect({ ...base, source_path: '/a', target: 'javascript:alert(1)' })).rejects.toThrow(/site path/);
    await expect(dataStore.saveRedirect({ ...base, source_path: '/same/', target: '/same' })).rejects.toThrow(/loop/);
    await expect(dataStore.saveRedirect({ ...base, source_path: 'no-slash', target: '/blog' })).rejects.toThrow(/old address/);
    await dataStore.saveRedirect({ ...base, source_path: 'https://thedigital-librarian.com/LSA/', target: '/initiatives/librarian-spotlight-africa' });
    expect((await dataStore.getRedirects()).map(r => r.source_path)).toEqual(['/lsa']);
  });
});

describe('blog category address (/blog?category=…)', () => {
  const post = (over: Partial<BlogPost>): BlogPost => ({
    id: crypto.randomUUID(), title: 'T', slug: 's', excerpt: 'e', content: 'c', featured_image: '', video_url: '',
    category: 'Education', tags: [], author_name: 'A', author_role: '', author_avatar: '', published: true,
    published_at: '2024-01-01', reading_time: '1 min read', seo_title: '', seo_description: '', ...over,
  } as BlogPost);

  it('filters by main category or by a category kept as a tag, case-insensitively', async () => {
    localStorage.setItem('thedl_blog_posts', JSON.stringify([
      post({ title: 'Main Library', slug: 'a', category: 'Library' }),
      post({ title: 'Library as tag', slug: 'b', category: 'Education', tags: ['Library', 'News'] }),
      post({ title: 'Unrelated', slug: 'c', category: 'ICT' }),
      post({ title: 'Draft library', slug: 'd', category: 'Library', published: false }),
    ]));
    const c = await render(<Routes><Route path="/blog" element={<BlogListPage />} /></Routes>, '/blog?category=library');
    const titles = [...c.querySelectorAll('h2, h3')].map(h => h.textContent?.trim());
    expect(titles).toContain('Main Library');
    expect(titles).toContain('Library as tag');
    expect(titles).not.toContain('Unrelated');
    expect(titles).not.toContain('Draft library');
  });
});

describe('broken article images', () => {
  it('hides images that fail to load (and their figure) without affecting others', async () => {
    const c = await render(<SafeHtml hideBrokenImages html={'<figure><img src="https://x.invalid/missing.png" alt="gone"><figcaption>c</figcaption></figure><p><img src="https://x.invalid/ok.png" alt="fine"></p>'} />);
    const [broken, ok] = [...c.querySelectorAll('img')];
    await act(async () => { broken.dispatchEvent(new Event('error')); });
    expect((broken.closest('figure') as HTMLElement).style.display).toBe('none');
    expect(ok.style.display).toBe('');
  });
});
