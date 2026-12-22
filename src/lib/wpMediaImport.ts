/**
 * Client side of the WordPress media recovery: finds WordPress upload URLs in
 * imported items, asks /api/import-media to copy each one into Supabase Storage
 * (trying the old mirror at slyvester.havischools.com when the file is missing
 * on thedigital-librarian.com), then rewrites the item to use the new URLs.
 *
 * Failures never block the import: the original URL is kept and reported.
 */
import { supabase } from './supabase';
import { sanitizeHtml } from './sanitizeHtml';

const WP_HOSTS = ['www.thedigital-librarian.com', 'thedigital-librarian.com', 'slyvester.havischools.com'];

export function isWpUploadUrl(raw: string | undefined | null): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return (u.protocol === 'https:' || u.protocol === 'http:') &&
      WP_HOSTS.includes(u.hostname.toLowerCase()) &&
      u.pathname.startsWith('/wp-content/uploads/');
  } catch {
    return false;
  }
}

/**
 * Same file regardless of protocol, host, query string or fragment: the live site and
 * slyvester.havischools.com serve copies of the same WordPress uploads folder.
 */
export function mediaKey(raw: string): string {
  return decodeURIComponent(new URL(raw).pathname);
}

const LINKED_FILE = /\.(jpe?g|png|webp|gif|avif|pdf)$/i;

/** WordPress upload URLs used by one item: featured image, <img src>, and links to uploaded files. */
export function collectMediaUrls(item: { featured_image?: string; content?: string }): string[] {
  const found: string[] = [];
  const add = (u: string | null | undefined) => {
    if (u && isWpUploadUrl(u) && !found.includes(u)) found.push(u);
  };
  add(item.featured_image);
  if (item.content) {
    const doc = new DOMParser().parseFromString(item.content, 'text/html');
    doc.querySelectorAll('img[src]').forEach(img => add(img.getAttribute('src')));
    doc.querySelectorAll('a[href]').forEach(a => {
      const href = a.getAttribute('href');
      if (href && LINKED_FILE.test(new URL(href, 'https://x.invalid').pathname)) add(href);
    });
  }
  return found;
}

/** Map keyed by mediaKey(original) -> new public URL. */
export type MediaUrlMap = Map<string, string>;

function mapped(map: MediaUrlMap, raw: string | null): string | undefined {
  if (!raw || !isWpUploadUrl(raw)) return undefined;
  return map.get(mediaKey(raw));
}

/**
 * Replaces recovered URLs in content. srcset/sizes are dropped from images whose
 * src was replaced, because they list the old WordPress resized copies.
 */
export function rewriteContent(html: string, map: MediaUrlMap): string {
  if (!html || map.size === 0) return html;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  let changed = false;
  doc.querySelectorAll('img[src]').forEach(img => {
    const next = mapped(map, img.getAttribute('src'));
    if (next) {
      img.setAttribute('src', next);
      img.removeAttribute('srcset');
      img.removeAttribute('sizes');
      changed = true;
    }
  });
  doc.querySelectorAll('a[href]').forEach(a => {
    const next = mapped(map, a.getAttribute('href'));
    if (next) {
      a.setAttribute('href', next);
      changed = true;
    }
  });
  return changed ? sanitizeHtml(doc.body.innerHTML).trim() : html;
}

export function rewriteUrl(raw: string | undefined, map: MediaUrlMap): string | undefined {
  return mapped(map, raw ?? null) ?? raw;
}

export interface MediaFailure {
  url: string;
  error: string;
}

export interface RecoveredMedia {
  original: string;
  url: string;
  path: string;
  contentType: string;
  bytes: number;
  reused: boolean;
}

export interface MediaImportReport {
  map: MediaUrlMap;
  recovered: RecoveredMedia[];
  failed: MediaFailure[];
}

export interface MediaImportOptions {
  endpoint?: string;
  concurrency?: number;
  getToken?: () => Promise<string | null>;
  fetchImpl?: typeof fetch;
  onProgress?: (done: number, total: number, url: string) => void;
}

async function currentAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

/** Copies each unique URL once (duplicates across articles are imported a single time). */
export async function importWpMedia(urls: string[], opts: MediaImportOptions = {}): Promise<MediaImportReport> {
  const endpoint = opts.endpoint ?? '/api/import-media';
  const doFetch = opts.fetchImpl ?? fetch;
  const getToken = opts.getToken ?? currentAccessToken;

  const unique = new Map<string, string>();
  urls.filter(isWpUploadUrl).forEach(u => {
    const k = mediaKey(u);
    if (!unique.has(k)) unique.set(k, u);
  });
  const queue = [...unique.entries()];
  const report: MediaImportReport = { map: new Map(), recovered: [], failed: [] };
  if (queue.length === 0) return report;

  const token = await getToken();
  if (!token) {
    queue.forEach(([, u]) => report.failed.push({ url: u, error: 'Not signed in as an administrator.' }));
    return report;
  }

  let done = 0;
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [key, url] = next;
      try {
        const res = await doFetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ url }),
        });
        const body = await res.json().catch(() => null);
        if (res.ok && body?.ok && typeof body.url === 'string') {
          report.map.set(key, body.url);
          report.recovered.push({
            original: url, url: body.url, path: body.path, contentType: body.contentType,
            bytes: body.bytes, reused: Boolean(body.reused),
          });
        } else {
          report.failed.push({ url, error: body?.error || `Media service error (HTTP ${res.status}).` });
        }
      } catch {
        report.failed.push({ url, error: 'Could not reach the media import service.' });
      }
      done++;
      opts.onProgress?.(done, unique.size, url);
    }
  };
  await Promise.all(Array.from({ length: Math.min(opts.concurrency ?? 3, queue.length) }, worker));
  return report;
}

/**
 * Records recovered files in the Media Library (skipping ones already listed),
 * so they can be reused from the image picker. Returns the number added.
 */
export async function registerRecoveredMedia(
  recovered: RecoveredMedia[],
  store: {
    getMediaItems: () => Promise<{ file_url: string }[]>;
    saveMediaItem: (item: any) => Promise<void>;
  }
): Promise<number> {
  if (recovered.length === 0) return 0;
  const existing = new Set((await store.getMediaItems()).map(m => m.file_url));
  let added = 0;
  for (const r of recovered) {
    if (existing.has(r.url)) continue;
    const fileName = r.path.split('/').pop() || r.path;
    await store.saveMediaItem({
      id: crypto.randomUUID(),
      title: fileName.replace(/\.[^.]+$/, ''),
      file_name: fileName,
      file_url: r.url,
      file_type: r.contentType === 'application/pdf' ? 'pdf' : 'image',
      file_size: `${(r.bytes / 1024).toFixed(1)} KB`,
      created_at: new Date().toISOString(),
    });
    existing.add(r.url);
    added++;
  }
  return added;
}
