import { describe, it, expect } from 'vitest';
import { convertWordPressContentToSections } from './wordpressImporter';
import { sanitizeArticleContent } from './wordpressXmlParser';

const text = (sections: ReturnType<typeof convertWordPressContentToSections>) =>
  sections.filter(s => s.type === 'rich_text').map(s => String((s.data as any).content)).join(' ');

describe('page conversion keeps the content', () => {
  it('page-builder content with wrapped headings is kept in full (not split and lost)', () => {
    const elementor = `
      <div class="elementor-widget"><div class="elementor-widget-container"><h2>About the campaign</h2></div></div>
      <div class="elementor-widget"><div class="elementor-widget-container"><p>Libraries should be visible on Google Maps.</p></div></div>
      <div class="elementor-widget"><div class="elementor-widget-container"><h2>How to take part</h2></div></div>
      <div class="elementor-widget"><div class="elementor-widget-container"><p>Create or claim your library's profile.</p></div></div>`;
    const sections = convertWordPressContentToSections('LML', '', elementor);
    const t = text(sections);
    expect(t).toContain('Libraries should be visible on Google Maps.');
    expect(t).toContain("Create or claim your library's profile.");
  });

  it('plain content with sibling headings is still split into sections', () => {
    const plain = '<h2>One</h2><p>First part.</p><h2>Two</h2><p>Second part.</p>';
    const rich = convertWordPressContentToSections('T', '', plain).filter(s => s.type === 'rich_text');
    expect(rich.map(s => (s.data as any).heading)).toEqual(['One', 'Two']);
  });
});

describe('old-site page furniture is removed from imported content', () => {
  it('removes Elementor menus, social icons and forms but keeps the content', () => {
    const html = `
      <div class="elementor-widget-nav-menu"><nav class="elementor-nav-menu--main"><ul><li><a href="/about-me/">ABOUT</a></li></ul></nav></div>
      <div class="elementor-menu-toggle">Menu</div>
      <p>Real campaign text.</p>
      <div class="elementor-widget-social-icons"><a href="https://facebook.com/x">Facebook</a></div>
      <form action="/wp-admin/admin-ajax.php"><input name="email"></form>`;
    const out = sanitizeArticleContent(html);
    expect(out).toContain('Real campaign text.');
    expect(out).not.toMatch(/ABOUT|Menu|Facebook|<form|<input/);
  });
});
