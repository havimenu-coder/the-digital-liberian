import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act } from 'react';
import { renderAt, flush } from '../test/render';
import {
  saveContentDraft, publishContent, unpublishContent, restoreRevision, getContentHistory,
  getContentEntries, sectionStatus, cleanValues, loadPublishedContent,
} from './siteContent';
import { mergeSection, sectionByKey, CONTENT_SECTIONS } from '../content/registry';
import { ContactPage } from '../pages/ContactPage';
import { AdminWebsiteContent } from '../admin/AdminWebsiteContent';
import { AdminToaster } from '../admin/components/adminNotify';

// Local (no Supabase) mode. Database-level privacy (drafts unreadable by visitors) is
// tested on PostgreSQL in the migration tests.

let unmount: (() => void) | undefined;
beforeEach(async () => { localStorage.clear(); window.history.replaceState(null, '', '/'); await loadPublishedContent(true); });
afterEach(() => { unmount?.(); unmount = undefined; vi.restoreAllMocks(); });

const hero = sectionByKey('contact.hero')!;

describe('content registry', () => {
  it('every section has defaults for every field, and unique keys', () => {
    expect(new Set(CONTENT_SECTIONS.map(s => s.key)).size).toBe(CONTENT_SECTIONS.length);
    for (const s of CONTENT_SECTIONS) for (const f of s.fields) expect(s.defaults[f.name], `${s.key}.${f.name}`).toBeDefined();
  });

  it('merging ignores unknown fields, wrong types and empty values', () => {
    const v = mergeSection(hero, { title: 'New', intro: '', eyebrow: 42, extra: '<script>' });
    expect(v).toEqual({ ...hero.defaults, title: 'New' });
    expect(mergeSection(hero, null)).toEqual(hero.defaults);
  });

  it('refuses unsafe links when saving', () => {
    const channels = sectionByKey('contact.channels')!;
    expect(() => cleanValues(channels, { ...channels.defaults, whatsappUrl: 'javascript:alert(1)' })).toThrow(/must start with/);
    expect(cleanValues(channels, { ...channels.defaults, whatsappUrl: 'https://wa.me/123' }).whatsappUrl).toBe('https://wa.me/123');
  });
});

describe('publishing workflow', () => {
  it('draft -> publish -> unpublish, with history and restore', async () => {
    await saveContentDraft('contact.hero', { ...hero.defaults, title: 'Draft title' });
    let e = (await getContentEntries())['contact.hero'];
    expect(sectionStatus(e)).toBe('draft');
    expect((await loadPublishedContent(true))['contact.hero']).toBeUndefined(); // visitors: built-in text

    await publishContent('contact.hero');
    e = (await getContentEntries())['contact.hero'];
    expect(sectionStatus(e)).toBe('published');
    expect((await loadPublishedContent(true))['contact.hero']).toMatchObject({ title: 'Draft title' });

    await saveContentDraft('contact.hero', { ...hero.defaults, title: 'Second version' });
    expect(sectionStatus((await getContentEntries())['contact.hero'])).toBe('published-with-draft');
    expect((await loadPublishedContent(true))['contact.hero']).toMatchObject({ title: 'Draft title' }); // still the published one
    await publishContent('contact.hero');

    const history = await getContentHistory('contact.hero');
    expect(history.map(h => h.action)).toEqual(['publish', 'publish']);
    expect(history[0].snapshot).toMatchObject({ title: 'Draft title' }); // the previous live version

    await restoreRevision('contact.hero', history[0]);
    e = (await getContentEntries())['contact.hero'];
    expect(e.draft).toMatchObject({ title: 'Draft title' });
    expect(e.published).toMatchObject({ title: 'Second version' }); // restore only changes the draft

    await unpublishContent('contact.hero');
    expect((await loadPublishedContent(true))['contact.hero']).toBeUndefined();
    expect((await getContentEntries())['contact.hero'].draft).toBeTruthy(); // draft kept
  });

  it('cannot publish without a draft', async () => {
    await expect(publishContent('contact.form')).rejects.toThrow(/no draft/);
  });
});

describe('Contact page', () => {
  it('shows exactly the current built-in text until something is published', async () => {
    const r = await renderAt(<ContactPage />, { path: '/contact', route: '/contact' });
    unmount = r.unmount;
    const t = r.container.textContent || '';
    expect(r.container.querySelector('h1')?.textContent?.trim()).toBe('Connect With The Digital Librarian');
    expect(t).toContain('Have a problem worth solving?');
    expect(t).toContain('GET IN TOUCH WITH ME OR MY TEAM');
    expect(r.container.querySelector('a[href="https://wa.me/message/VV5A32BESJYHC1"]')).not.toBeNull();
    expect(r.container.querySelector('a[href="tel:07030413987"]')).not.toBeNull();
    expect(r.container.querySelector('a[href="mailto:didigitallibrarian@gmail.com"]')).not.toBeNull();
    expect(r.container.querySelectorAll('select option')).toHaveLength(6);
  });

  it('shows published content, but never an unpublished draft', async () => {
    await saveContentDraft('contact.hero', { ...hero.defaults, title: 'Published title' });
    await publishContent('contact.hero');
    await saveContentDraft('contact.hero', { ...hero.defaults, title: 'Secret draft' });
    await loadPublishedContent(true);
    const r = await renderAt(<ContactPage />, { path: '/contact', route: '/contact' });
    unmount = r.unmount;
    await flush();
    expect(r.container.querySelector('h1')?.textContent?.trim()).toBe('Published title');
    expect(r.container.textContent).not.toContain('Secret draft');
  });
});

describe('Admin → Website Content', () => {
  it('edits, saves a draft and publishes through the screen', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const r = await renderAt(<><AdminWebsiteContent /><AdminToaster /></>, { path: '/admin/website-content', route: '/admin/website-content' });
    unmount = r.unmount;
    await flush();
    const c = r.container;
    const btn = (re: RegExp) => [...c.querySelectorAll('button')].find(b => re.test((b.textContent || '').trim())) as HTMLButtonElement;
    expect(c.querySelector('[data-testid=section-status]')?.textContent).toBe('Built-in text');
    expect(btn(/^Publish$/).disabled).toBe(true);

    const title = c.querySelector('#field-contact\\.hero-title') as HTMLInputElement;
    expect(title.value).toBe('Connect With The Digital Librarian');
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(title, 'Edited title');
      title.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => { btn(/^Save draft$/).click(); }); await flush();
    expect(c.querySelector('[data-testid=section-status]')?.textContent).toBe('Draft (not live)');
    await act(async () => { btn(/^Publish$/).click(); }); await flush();
    expect(c.querySelector('[data-testid=section-status]')?.textContent).toBe('Published');
    expect((await loadPublishedContent(true))['contact.hero']).toMatchObject({ title: 'Edited title' });
    expect(document.body.textContent).toContain('Published: now live on the website');
  });
});
