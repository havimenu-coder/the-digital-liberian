import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { renderAt, flush } from '../../test/render';
import { Footer } from './Footer';
import { saveContentDraft, publishContent, loadPublishedContent } from '../../lib/siteContent';
import { sectionByKey } from '../../content/registry';

let unmount: (() => void) | undefined;
beforeEach(async () => { localStorage.clear(); await loadPublishedContent(true); });
afterEach(() => { unmount?.(); unmount = undefined; });

const hrefs = (root: ParentNode) => [...root.querySelectorAll('ul a')].map(a => a.getAttribute('href'));

describe('footer content', () => {
  it('shows the built-in columns until something is published', async () => {
    const r = await renderAt(<Footer />); unmount = r.unmount; await flush();
    expect([...r.container.querySelectorAll('h4')].map(h => h.textContent)).toEqual(['About', 'Explore', 'Connect']);
    expect(hrefs(r.container)).toHaveLength(15);
    expect(hrefs(r.container)).toContain('/about#values');
  });

  it('shows published links, and never renders an unsafe address', async () => {
    const def = sectionByKey('footer.links')!;
    await saveContentDraft('footer.links', { ...def.defaults, aboutLinks: ['Our story | /about', 'Bad | javascript:alert(1)', 'no separator'] });
    await publishContent('footer.links');
    const r = await renderAt(<Footer />); unmount = r.unmount; await flush();
    expect(r.container.textContent).toContain('Our story');
    expect(r.container.textContent).not.toContain('no separator');
    expect(r.container.innerHTML).not.toContain('javascript:');
  });
});
