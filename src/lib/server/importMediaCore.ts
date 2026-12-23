/**
 * Server-side core of the WordPress media importer (used by api/import-media.ts
 * on Vercel and by the Vite dev middleware). It has no dependencies so it can be
 * unit-tested with a fake fetch.
 *
 * Security model:
 *  - The caller must send a Supabase access token for an account whose
 *    app_metadata.role is 'admin' (checked against Supabase Auth, not trusted
 *    from the request).
 *  - Only https/http URLs on the allow-listed WordPress hosts under
 *    /wp-content/uploads/ are fetched; redirects are followed only to those hosts.
 *  - Only JPEG/PNG/WebP/GIF/AVIF images and PDFs up to MAX_BYTES are accepted,
 *    and the file's leading bytes must match the declared type (so an HTML
 *    "not found" page served with status 200 is never stored as an image).
 *  - The upload uses the admin's own token, so Storage RLS still applies; the
 *    server holds no secret keys.
 */

export const MEDIA_BUCKET = 'media';
export const MAX_BYTES = 15 * 1024 * 1024;
export const MAX_REDIRECTS = 3;

/** The live site, then the old WordPress mirror that still holds the originals. */
export const PRIMARY_HOSTS = ['www.thedigital-librarian.com', 'thedigital-librarian.com'];
export const MIRROR_HOST = 'slyvester.havischools.com';
export const ALLOWED_HOSTS = [...PRIMARY_HOSTS, MIRROR_HOST];
const UPLOADS_PREFIX = '/wp-content/uploads/';

export const ALLOWED_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'application/pdf': 'pdf',
};

export type FetchLike = (input: string, init?: Record<string, any>) => Promise<{
  status: number;
  headers: { get(name: string): string | null };
  arrayBuffer(): Promise<ArrayBuffer>;
  json(): Promise<any>;
  text(): Promise<string>;
}>;

export interface ImportMediaEnv {
  supabaseUrl: string;
  supabaseKey: string;
  fetchImpl: FetchLike;
}

export interface ImportMediaSuccess {
  ok: true;
  url: string;
  path: string;
  source: string;
  contentType: string;
  bytes: number;
  reused: boolean;
}

export interface ImportMediaFailure {
  ok: false;
  error: string;
}

export type ImportMediaResponse = { status: number; body: ImportMediaSuccess | ImportMediaFailure };

const fail = (status: number, error: string): ImportMediaResponse => ({ status, body: { ok: false, error } });

/** True for a WordPress upload URL on one of the allow-listed hosts. */
export function isAllowedWpUploadUrl(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
  if (u.username || u.password || (u.port && u.port !== '80' && u.port !== '443')) return false;
  if (!ALLOWED_HOSTS.includes(u.hostname.toLowerCase())) return false;
  const path = decodeURIComponent(u.pathname);
  return path.startsWith(UPLOADS_PREFIX) && !path.includes('..') && !path.includes('\\');
}

/**
 * Internet Archive copies of upload files, as the last fallback when a file exists neither
 * on the site nor on the mirror. Only raw ("id_") archive copies of allowed upload URLs.
 */
const ARCHIVE_PREFIX = /^https:\/\/web\.archive\.org\/web\/(\d{1,14})id_\/(https?:\/\/.+)$/i;

/** The original upload URL inside an Internet Archive address, or null if it is not one we accept. */
export function archivedOriginal(raw: string): string | null {
  const m = ARCHIVE_PREFIX.exec(String(raw || ''));
  return m && isAllowedWpUploadUrl(m[2]) ? m[2] : null;
}

/** An allowed upload URL, or an Internet Archive raw copy of one. */
export const isAllowedSource = (raw: string) => isAllowedWpUploadUrl(raw) || archivedOriginal(raw) !== null;

/** Strips WordPress's generated size suffix: photo-300x200.jpg -> photo.jpg */
export function originalSizePath(path: string): string {
  return path.replace(/-\d{2,5}x\d{2,5}(\.[a-z0-9]+)$/i, '$1');
}

/**
 * URLs to try, in order: the exact file at the given address, the same file on
 * the mirror, then the full-size original (WordPress resized copies are not
 * always kept) on both hosts.
 */
export function candidateUrls(raw: string): string[] {
  const u = new URL(raw);
  const paths = [u.pathname];
  const full = originalSizePath(u.pathname);
  if (full !== u.pathname) paths.push(full);
  const hosts = u.hostname.toLowerCase() === MIRROR_HOST ? [MIRROR_HOST] : [u.hostname.toLowerCase(), MIRROR_HOST];
  const out: string[] = [];
  for (const p of paths) {
    for (const h of hosts) {
      const candidate = `https://${h}${p}`;
      if (!out.includes(candidate)) out.push(candidate);
    }
  }
  // Last resort: the Internet Archive's copy from the old live site (it redirects to the
  // nearest capture). Only for files of the old site, exact size first, then full size.
  if (u.hostname.toLowerCase() !== MIRROR_HOST) {
    for (const p of paths) out.push(`https://web.archive.org/web/2id_/https://${PRIMARY_HOSTS[1]}${p}`);
  }
  return out;
}

/** Storage object path: wp-media/<yyyy>/<mm>/<safe-file-name>, stable per source file. */
export function storagePathFor(sourceUrl: string): string {
  const path = decodeURIComponent(new URL(archivedOriginal(sourceUrl) ?? sourceUrl).pathname).slice(UPLOADS_PREFIX.length);
  const parts = path.split('/').filter(Boolean);
  const file = parts.pop() || 'file';
  const safeFile = file
    .normalize('NFKD')
    .replace(/[^\w.-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+/, '')
    .toLowerCase()
    .slice(-150) || 'file';
  const folders = parts.filter(p => /^\d{4}$|^\d{2}$/.test(p)).slice(0, 2);
  return ['wp-media', ...folders, safeFile].join('/');
}

/** Checks the leading bytes against the declared type. */
export function sniffMatches(contentType: string, bytes: Uint8Array): boolean {
  const b = bytes;
  const ascii = (start: number, len: number) => String.fromCharCode(...Array.from(b.slice(start, start + len)));
  switch (contentType) {
    case 'image/jpeg': return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case 'image/png': return b[0] === 0x89 && ascii(1, 3) === 'PNG';
    case 'image/gif': return ascii(0, 4) === 'GIF8';
    case 'image/webp': return ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP';
    case 'image/avif': return ascii(4, 4) === 'ftyp' && /avi[fs]/.test(ascii(8, 4));
    case 'application/pdf': return ascii(0, 5) === '%PDF-';
    default: return false;
  }
}

async function verifyAdmin(token: string, env: ImportMediaEnv): Promise<ImportMediaResponse | null> {
  if (!token) return fail(401, 'Sign in as an administrator to import media.');
  let res;
  try {
    res = await env.fetchImpl(`${env.supabaseUrl}/auth/v1/user`, {
      headers: { apikey: env.supabaseKey, Authorization: `Bearer ${token}` },
    });
  } catch {
    return fail(502, 'Could not reach Supabase to check your sign-in. Try again.');
  }
  if (res.status !== 200) return fail(401, 'Your admin session has expired. Sign out and sign in again.');
  const user = await res.json().catch(() => null);
  if (user?.app_metadata?.role !== 'admin') return fail(403, 'Only administrators can import media.');
  return null;
}

type Fetched = { url: string; contentType: string; data: Uint8Array };

/** Fetches one candidate, following redirects only to allow-listed upload URLs. */
async function fetchVerified(url: string, env: ImportMediaEnv): Promise<Fetched | string> {
  let current = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let res;
    try {
      res = await env.fetchImpl(current, { redirect: 'manual', headers: { Accept: 'image/*,application/pdf' } });
    } catch {
      return 'the server could not be reached';
    }
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get('location');
      if (!next) return `redirect without a location (${res.status})`;
      const resolved = new URL(next, current).toString();
      if (!isAllowedSource(resolved)) return 'redirected to an address outside the allowed WordPress hosts';
      current = resolved;
      continue;
    }
    if (res.status !== 200) return `not found (HTTP ${res.status})`;
    const contentType = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_TYPES[contentType]) {
      return contentType.startsWith('text/html')
        ? 'the address returned a web page instead of a file (the file is missing)'
        : `unsupported file type (${contentType || 'unknown'})`;
    }
    const declared = Number(res.headers.get('content-length') || '0');
    if (declared > MAX_BYTES) return `file is larger than ${MAX_BYTES / 1024 / 1024} MB`;
    const data = new Uint8Array(await res.arrayBuffer());
    if (data.byteLength === 0) return 'the file is empty';
    if (data.byteLength > MAX_BYTES) return `file is larger than ${MAX_BYTES / 1024 / 1024} MB`;
    if (!sniffMatches(contentType, data)) return `the file content is not a valid ${ALLOWED_TYPES[contentType].toUpperCase()}`;
    return { url: current, contentType, data };
  }
  return 'too many redirects';
}

export async function handleImportMedia(
  input: { authorization?: string | null; body: any },
  env: ImportMediaEnv
): Promise<ImportMediaResponse> {
  if (!env.supabaseUrl || !env.supabaseKey) {
    return fail(500, 'Media import is not configured on the server (Supabase URL/key missing).');
  }
  const token = (input.authorization || '').replace(/^Bearer\s+/i, '').trim();
  const denied = await verifyAdmin(token, env);
  if (denied) return denied;

  const url = typeof input.body?.url === 'string' ? input.body.url.trim() : '';
  if (!url || url.length > 2000 || !isAllowedWpUploadUrl(url)) {
    return fail(400, 'Only files under /wp-content/uploads/ on thedigital-librarian.com or slyvester.havischools.com can be imported.');
  }

  const reasons: string[] = [];
  let found: Fetched | null = null;
  for (const candidate of candidateUrls(url)) {
    const result = await fetchVerified(candidate, env);
    if (typeof result === 'string') {
      reasons.push(`${new URL(candidate).hostname}${new URL(candidate).pathname}: ${result}`);
      continue;
    }
    found = result;
    break;
  }
  if (!found) return fail(404, `Image not recovered. ${reasons.join('; ')}`);

  const path = storagePathFor(found.url);
  const encodedPath = path.split('/').map(encodeURIComponent).join('/');
  const publicUrl = `${env.supabaseUrl}/storage/v1/object/public/${MEDIA_BUCKET}/${encodedPath}`;
  const base = {
    ok: true as const,
    url: publicUrl,
    path,
    source: found.url,
    contentType: found.contentType,
    bytes: found.data.byteLength,
  };

  let upload;
  try {
    upload = await env.fetchImpl(`${env.supabaseUrl}/storage/v1/object/${MEDIA_BUCKET}/${encodedPath}`, {
      method: 'POST',
      headers: {
        apikey: env.supabaseKey,
        Authorization: `Bearer ${token}`,
        'Content-Type': found.contentType,
        'Cache-Control': 'max-age=31536000',
        'x-upsert': 'false',
      },
      body: found.data,
    });
  } catch {
    return fail(502, 'The file was downloaded but could not be sent to Supabase Storage. Try again.');
  }
  if (upload.status === 200 || upload.status === 201) {
    return { status: 200, body: { ...base, reused: false } };
  }
  const text = await upload.text().catch(() => '');
  // Same source file imported before: the stored copy is reused (no duplicate).
  if (upload.status === 409 || /already exists|duplicate/i.test(text)) {
    return { status: 200, body: { ...base, reused: true } };
  }
  if (upload.status === 401 || upload.status === 403 || /row-level security/i.test(text)) {
    return fail(403, 'Supabase Storage refused the upload for this account.');
  }
  return fail(502, `Supabase Storage refused the file (HTTP ${upload.status}).`);
}
