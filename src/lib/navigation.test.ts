import { describe, it, expect } from 'vitest';
import { prepareNavigation, resolveNavigation, normalizePath } from './navigation';
import type { NavigationItem } from '../types';

const DEFAULT_LABELS = ['Home', 'About', 'Solutions', 'Upskilling Library', 'Initiatives', 'Connect'];

describe('resolveNavigation', () => {
  it('falls back to the built-in menu when the CMS returns no items', () => {
    expect(resolveNavigation([]).map(i => i.label)).toEqual(DEFAULT_LABELS);
    expect(resolveNavigation(null).map(i => i.label)).toEqual(DEFAULT_LABELS);
    expect(resolveNavigation(undefined).map(i => i.label)).toEqual(DEFAULT_LABELS);
  });

  it('built-in menu includes the dropdown children', () => {
    const about = resolveNavigation([]).find(i => i.label === 'About')!;
    expect(about.children?.map(c => c.url)).toEqual(['/about', '/about/sylvester-ebhonu', '/about/team']);
  });

  it('uses CMS items when present, sorted by order', () => {
    const cms: NavigationItem[] = [
      { id: 'b', label: 'Second', url: '/b', order: 2, open_in_new_tab: false },
      { id: 'a', label: 'First', url: '/a', order: 1, open_in_new_tab: false }
    ];
    expect(resolveNavigation(cms).map(i => i.label)).toEqual(['First', 'Second']);
  });

  it('falls back when every CMS item is invalid or an admin link', () => {
    const cms = [
      { id: 'x', label: 'Admin', url: '/admin', order: 1, open_in_new_tab: false },
      { id: 'y', label: '', url: '/empty-label', order: 2, open_in_new_tab: false },
      { id: 'z', label: 'No URL', url: undefined as unknown as string, order: 3, open_in_new_tab: false }
    ];
    expect(resolveNavigation(cms).map(i => i.label)).toEqual(DEFAULT_LABELS);
  });
});

describe('required LAM Resources menu link (Supabase menu connected)', () => {
  const upskilling = (children: { id: string; label: string; url: string; order: number }[]): NavigationItem => ({
    id: 'u', label: 'Upskilling Library', url: '/upskilling-library', order: 4, open_in_new_tab: false, children
  });
  const lamLinks = (items: NavigationItem[]) =>
    items.flatMap(i => [i, ...(i.children ?? [])]).filter(i => normalizePath(i.url) === '/lam-resources');

  it('adds LAM Resources under Upskilling Library when the CMS menu does not have it', () => {
    const nav = resolveNavigation([
      { id: 'h', label: 'Home', url: '/', order: 1, open_in_new_tab: false },
      upskilling([{ id: 'c1', label: 'TheDL Blog', url: '/blog', order: 1 }])
    ]);
    const children = nav.find(i => i.label === 'Upskilling Library')!.children!;
    expect(children.map(c => c.label)).toEqual(['TheDL Blog', 'LAM Resources']);
    expect(lamLinks(nav)).toHaveLength(1);
  });

  it.each(['/lam-resources', '/lam-resources/', '/LAM-Resources/', '/lam-resources?ref=menu'])(
    'does not duplicate it when the CMS already links to %s', url => {
      const nav = resolveNavigation([upskilling([{ id: 'x', label: 'LAM (from CMS)', url, order: 2 }])]);
      expect(lamLinks(nav)).toHaveLength(1);
      expect(lamLinks(nav)[0].label).toBe('LAM (from CMS)');
    });

  it('does not duplicate it when the CMS places the link elsewhere in the menu', () => {
    const nav = resolveNavigation([
      upskilling([]),
      { id: 'r', label: 'Resources', url: '/resources', order: 5, open_in_new_tab: false, children: [{ id: 'l', label: 'LAM', url: '/lam-resources/', order: 1 }] }
    ]);
    expect(lamLinks(nav)).toHaveLength(1);
    expect(nav.find(i => i.label === 'Upskilling Library')!.children).toEqual([]);
  });

  it('respects a CMS menu that has removed the Upskilling Library parent', () => {
    const nav = resolveNavigation([{ id: 'h', label: 'Home', url: '/', order: 1, open_in_new_tab: false }]);
    expect(lamLinks(nav)).toHaveLength(0);
  });

  it('appears exactly once in the built-in menu', () => {
    expect(lamLinks(resolveNavigation([]))).toHaveLength(1);
  });

  it('normalizes paths for comparison', () => {
    expect(normalizePath('/LAM-Resources/')).toBe('/lam-resources');
    expect(normalizePath(' / ')).toBe('/');
    expect(normalizePath('/a#b')).toBe('/a');
  });
});

describe('prepareNavigation', () => {
  it('removes admin and invalid children and sorts them', () => {
    const [item] = prepareNavigation([{
      id: 'p', label: 'Parent', url: '/p', order: 1, open_in_new_tab: false,
      children: [
        { id: 'c2', label: 'Two', url: '/two', order: 2 },
        { id: 'c0', label: 'Secret', url: '/admin/settings', order: 0 },
        { id: 'c1', label: 'One', url: '/one', order: 1 }
      ]
    }]);
    expect(item.children?.map(c => c.label)).toEqual(['One', 'Two']);
  });
});
