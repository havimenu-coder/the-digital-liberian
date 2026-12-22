import { describe, it, expect, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { App } from '../App';
import { flush } from '../test/render';
import { LAM_RESOURCES, lamResourceUrl } from '../lib/lamResources';
import { resolveNavigation } from '../lib/navigation';

let cleanup: (() => void) | undefined;
afterEach(() => { cleanup?.(); cleanup = undefined; });

async function renderApp(route: string) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => { root.render(<MemoryRouter initialEntries={[route]}><App /></MemoryRouter>); });
  await flush();
  cleanup = () => { act(() => root.unmount()); container.remove(); };
  return container;
}

describe('LAM Resources page', () => {
  for (const route of ['/lam-resources/', '/lam-resources']) {
    it(`renders at ${route} (old-site URL with and without trailing slash)`, async () => {
      const c = await renderApp(route);
      expect(c.querySelector('main h1')?.textContent).toBe('Library Automation Masterclass (LAM) Resources');
      expect(c.textContent).toContain('Access training materials, presentations, practical assignments and programme resources from the Library Automation Masterclass.');
      expect(c.textContent).not.toContain('Page Not Found');
    });
  }

  for (const route of ['/lam', '/lam/', '/LAM', '/lame', '/lame/']) {
    it(`redirects the old programme page ${route} to the resources page`, async () => {
      const c = await renderApp(route);
      expect(c.querySelector('main h1')?.textContent).toBe('Library Automation Masterclass (LAM) Resources');
    });
  }

  it('declares the /lam and /lame server-side redirects for Vercel', async () => {
    const { readFileSync } = await import('node:fs');
    const config = JSON.parse(readFileSync('vercel.json', 'utf8'));
    const redirects = config.redirects as { source: string; destination: string; permanent: boolean }[];
    expect(redirects.map(r => r.source).sort()).toEqual(['/lam', '/lam/', '/lame', '/lame/']);
    for (const r of redirects) {
      expect(r.destination).toBe('/lam-resources/');
      expect(r.permanent).toBe(false);
    }
    // The PDFs must keep being served as files: Vercel checks the filesystem before rewrites,
    // and the rewrites only send non-file page addresses to the page function (Phase 3, Stage 1).
    expect(config.rewrites).toEqual([
      { source: '/sitemap.xml', destination: '/api/sitemap' },
      { source: '/((?!api/).*)', destination: '/api/page?path=/$1' },
    ]);
    for (const r of LAM_RESOURCES) {
      expect(readFileSync(`public${lamResourceUrl(r)}`).subarray(0, 5).toString()).toBe('%PDF-');
    }
  });

  it('shows the three categories with all 10 documents', async () => {
    const c = await renderApp('/lam-resources/');
    const headings = Array.from(c.querySelectorAll('main section h2')).map(h => h.textContent);
    expect(headings).toEqual(['Training and presentation materials', 'Practical assignments', 'Programme brochure']);
    expect(c.querySelectorAll('[data-testid="lam-resource"]')).toHaveLength(10);
    expect(c.textContent).toContain('10 documents · 129 pages');
  });

  it('every card has a title, PDF indicator, page count, presenter and working View/Download links', async () => {
    const c = await renderApp('/lam-resources/');
    const cards = Array.from(c.querySelectorAll('[data-testid="lam-resource"]'));
    for (const r of LAM_RESOURCES) {
      const card = cards.find(el => el.querySelector('h3')?.textContent === r.title);
      expect(card, r.title).toBeTruthy();
      expect(card!.textContent).toContain('PDF');
      expect(card!.textContent).toContain(`${r.pages} pages`);
      if (r.presenter) expect(card!.textContent).toContain(r.presenter);

      const view = card!.querySelector('a[aria-label^="View PDF"]') as HTMLAnchorElement;
      const download = card!.querySelector('a[aria-label^="Download PDF"]') as HTMLAnchorElement;
      expect(view.getAttribute('href')).toBe(lamResourceUrl(r));
      expect(view.getAttribute('target')).toBe('_blank');
      expect(view.getAttribute('rel')).toContain('noopener');
      expect(download.getAttribute('href')).toBe(lamResourceUrl(r));
      expect(download.getAttribute('download')).toBe(r.file);
    }
  });

  it('is listed under the Upskilling Library menu without changing the existing items', () => {
    const upskilling = resolveNavigation([]).find(i => i.label === 'Upskilling Library')!;
    expect(upskilling.children!.map(c => c.label)).toEqual([
      'Resource Library & Books', 'AI Productivity Tools Directory', 'Courses & Masterclasses', 'TheDL Blog', 'LAM Resources'
    ]);
    expect(upskilling.children!.at(-1)!.url).toBe('/lam-resources');
  });
});
