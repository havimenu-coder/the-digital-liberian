import { describe, it, expect, afterEach } from 'vitest';
import { renderAt } from '../../test/render';
import { TestimonialsSection } from './TestimonialsSection';
import { AboutPage } from '../../pages/AboutPage';

// Phase 3, Stage 0: no unverified Google claims and no known-broken links on the public site.

let unmount: (() => void) | undefined;
afterEach(() => { unmount?.(); unmount = undefined; });

describe('Testimonials section', () => {
  it('is titled "Testimonials" and shows the genuine testimonials', async () => {
    const r = await renderAt(<TestimonialsSection />);
    unmount = r.unmount;
    expect(r.container.querySelector('h2')?.textContent?.trim()).toBe('Testimonials');
    expect(r.container.querySelector('blockquote')?.textContent?.length).toBeGreaterThan(10);
  });

  it('makes no unverified Google rating claim and has no placeholder review link', async () => {
    const r = await renderAt(<TestimonialsSection />);
    unmount = r.unmount;
    const text = r.container.textContent || '';
    expect(text).not.toMatch(/Google Rating|Google Reviews|Verified Community Reviews|5\.0/);
    expect(r.container.querySelector('a[href*="g.page/r/review"]')).toBeNull();
  });
});

describe('About page', () => {
  it('does not link to the invalid Google Scholar profile id', async () => {
    const r = await renderAt(<AboutPage />, { path: '/about', route: '/about' });
    unmount = r.unmount;
    expect(r.container.querySelector('a[href*="citations?user=SylvesterEbhonu"]')).toBeNull();
    expect(r.container.querySelector('main, div')).not.toBeNull();
  });
});

describe('AI tools directory', () => {
  it('does not list tools tagged "Discontinued"', async () => {
    localStorage.clear();
    const { UpskillingLibraryPage } = await import('../../pages/UpskillingLibraryPage');
    const r = await renderAt(<UpskillingLibraryPage />, { path: '/upskilling-library', route: '/upskilling-library' });
    unmount = r.unmount;
    const text = r.container.textContent || '';
    expect(text).not.toContain('Tome');
    expect(text).toContain('Merative (formerly IBM Watson Health)');
  });
});
