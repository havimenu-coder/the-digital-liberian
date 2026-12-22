import React, { useEffect, useMemo, useRef } from 'react';
import { sanitizeHtml } from '../../lib/sanitizeHtml';

interface SafeHtmlProps {
  html: string | null | undefined;
  className?: string;
  /** Hide images that fail to load (e.g. WordPress images that could not be recovered). */
  hideBrokenImages?: boolean;
}

/**
 * The ONLY component allowed to use dangerouslySetInnerHTML
 * (enforced by scripts/check-raw-html.js). Always sanitizes at render time,
 * which also protects content already stored in the database.
 */
export const SafeHtml: React.FC<SafeHtmlProps> = ({ html, className, hideBrokenImages = false }) => {
  const clean = useMemo(() => sanitizeHtml(html), [html]);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!hideBrokenImages || !el) return;
    const hide = (img: HTMLImageElement) => {
      // Hide the whole figure when the image is its only content, so no empty frame remains.
      const figure = img.closest('figure');
      (figure && figure.querySelectorAll('img').length === 1 ? figure : img).style.display = 'none';
    };
    // 'error' does not bubble, so listen in the capture phase.
    const onError = (e: Event) => { if (e.target instanceof HTMLImageElement) hide(e.target); };
    el.addEventListener('error', onError, true);
    // Images that already failed before the listener was attached.
    el.querySelectorAll('img').forEach(img => { if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) hide(img); });
    return () => el.removeEventListener('error', onError, true);
  }, [clean, hideBrokenImages]);

  return <div ref={ref} className={className} dangerouslySetInnerHTML={{ __html: clean }} />;
};
