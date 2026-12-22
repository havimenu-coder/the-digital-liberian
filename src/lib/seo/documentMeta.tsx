import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { staticPageMeta, fullTitle, plainDescription, canonicalUrl, DEFAULT_DESCRIPTION } from './routes';

/**
 * Keeps the page title, description, canonical link and robots tag current while
 * visitors move between pages inside the app (the server sets them on first load,
 * see api/page.ts). Uses the same metadata as the server.
 */
export interface DocumentMeta {
  title: string;
  description?: string;
  canonicalPath?: string;
  index?: boolean;
}

function setMeta(selector: string, create: () => HTMLElement, attr: string, value: string) {
  let el = document.head.querySelector(selector) as HTMLElement | null;
  if (!el) {
    el = create();
    document.head.appendChild(el);
  }
  el.setAttribute(attr, value);
}

export function applyDocumentMeta(meta: DocumentMeta) {
  document.title = meta.title;
  const description = plainDescription(meta.description) || DEFAULT_DESCRIPTION;
  setMeta('meta[name="description"]', () => Object.assign(document.createElement('meta'), { name: 'description' }), 'content', description);
  if (meta.canonicalPath) {
    setMeta('link[rel="canonical"]', () => Object.assign(document.createElement('link'), { rel: 'canonical' }), 'href', canonicalUrl(meta.canonicalPath));
  }
  setMeta('meta[name="robots"]', () => Object.assign(document.createElement('meta'), { name: 'robots' }), 'content',
    meta.index === false ? 'noindex, follow' : 'index, follow');
}

/** Sets this page's metadata while it is shown (for articles, events, custom pages, 404). */
export function useDocumentMeta(meta: DocumentMeta | null) {
  const key = meta ? JSON.stringify(meta) : '';
  useEffect(() => {
    if (meta) applyDocumentMeta(meta);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/** Fixed pages: title and description follow the address. Render once inside the router. */
export function RouteMeta() {
  const { pathname } = useLocation();
  useEffect(() => {
    const m = staticPageMeta(pathname);
    if (m) applyDocumentMeta({ title: m.title, description: m.description, canonicalPath: new URL(m.canonical).pathname, index: true });
    else if (pathname.startsWith('/admin')) applyDocumentMeta({ title: fullTitle('Admin'), index: false });
  }, [pathname]);
  return null;
}
