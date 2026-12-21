import type { NavigationItem } from '../types';
import { initialNavigation } from './seedData';

const isPublicUrl = (url: unknown): url is string =>
  typeof url === 'string' && url.trim() !== '' && !url.trim().startsWith('/admin');

const byOrder = (a: { order?: number }, b: { order?: number }) => (a.order ?? 0) - (b.order ?? 0);

/** Removes admin/invalid links and sorts items and their children by `order`. */
export function prepareNavigation(items: NavigationItem[] | null | undefined): NavigationItem[] {
  if (!Array.isArray(items)) return [];
  return items
    .filter(item => item && item.label && isPublicUrl(item.url))
    .sort(byOrder)
    .map(item => ({
      ...item,
      children: (item.children ?? [])
        .filter(child => child && child.label && isPublicUrl(child.url))
        .sort(byOrder)
    }));
}

/** Compares site paths ignoring case, query/hash and a trailing slash ("/LAM-Resources/" == "/lam-resources"). */
export const normalizePath = (url: string) =>
  url.trim().toLowerCase().split(/[?#]/)[0].replace(/\/+$/, '') || '/';

/**
 * Menu links that must stay available even when the CMS menu (Supabase) is used.
 * Each is added under its parent (matched by the parent's URL) only if no item or
 * sub-item anywhere in the menu already links to the same page, so it is never
 * duplicated. If the parent has been removed from the CMS menu, nothing is added.
 */
export const REQUIRED_MENU_LINKS: { parentUrl: string; link: NonNullable<NavigationItem['children']>[number] }[] = [
  { parentUrl: '/upskilling-library', link: { id: 'sub-up-lam', label: 'LAM Resources', url: '/lam-resources', order: 1000 } }
];

export function ensureRequiredLinks(items: NavigationItem[]): NavigationItem[] {
  const present = new Set<string>();
  for (const item of items) {
    present.add(normalizePath(item.url));
    for (const child of item.children ?? []) present.add(normalizePath(child.url));
  }
  return items.map(item => {
    const missing = REQUIRED_MENU_LINKS.filter(r =>
      normalizePath(item.url) === normalizePath(r.parentUrl) && !present.has(normalizePath(r.link.url)));
    if (!missing.length) return item;
    missing.forEach(r => present.add(normalizePath(r.link.url)));
    return { ...item, children: [...(item.children ?? []), ...missing.map(r => ({ ...r.link }))] };
  });
}

/**
 * The menu shown in the site header.
 *
 * Navigation is managed in the CMS (Supabase `navigation_items`). When that
 * source is empty or could not be loaded, the built-in site menu is used so the
 * header is never blank. As soon as the CMS has navigation items, they win,
 * plus any REQUIRED_MENU_LINKS the CMS menu does not already contain.
 */
export function resolveNavigation(cmsItems: NavigationItem[] | null | undefined): NavigationItem[] {
  const fromCms = prepareNavigation(cmsItems);
  return ensureRequiredLinks(fromCms.length > 0 ? fromCms : prepareNavigation(initialNavigation));
}
