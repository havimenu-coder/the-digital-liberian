import { describe, it, expect } from 'vitest';
import {
  handleImportMedia,
  candidateUrls,
  isAllowedWpUploadUrl,
  archivedOriginal,
  storagePathFor,
  sniffMatches,
  originalSizePath,
  FetchLike,
} from './importMediaCore';

const SUPA = 'https://proj.supabase.co';
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
const PDF = new TextEncoder().encode('%PDF-1.7 test');
const HTML = new TextEncoder().encode('<!doctype html><html></html>');

type Reply = { status: number; headers?: Record<string, string>; body?: Uint8Array | string | object };

function fakeFetch(routes: Record<string, Reply | ((init: any) => Reply)>) {
  const calls: { url: string; init: any }[] = [];
  const impl: FetchLike = async (url, init = {}) => {
    calls.push({ url, init });
    const route = routes[url] ?? { status: 404, headers: { 'content-type': 'text/html' }, body: HTML };
    const r = typeof route === 'function' ? route(init) : route;
    const headers = Object.fromEntries(Object.entries(r.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
    const bytes =
      r.body instanceof Uint8Array ? r.body :
      typeof r.body === 'string' ? new TextEncoder().encode(r.body) :
      new TextEncoder().encode(JSON.stringify(r.body ?? {}));
    return {
      status: r.status,
      headers: { get: (n: string) => headers[n.toLowerCase()] ?? null },
      arrayBuffer: async () => bytes.slice().buffer,
      json: async () => JSON.parse(new TextDecoder().decode(bytes)),
      text: async () => new TextDecoder().decode(bytes),
    };
  };
  return { impl, calls };
}

const adminAuth = { status: 200, body: { id: 'u1', app_metadata: { role: 'admin' } } };
const env = (impl: FetchLike) => ({ supabaseUrl: SUPA, supabaseKey: 'pk', fetchImpl: impl });
const uploadUrl = (path: string) => `${SUPA}/storage/v1/object/media/${path}`;
const run = (impl: FetchLike, url: string, auth = 'Bearer tok') =>
  handleImportMedia({ authorization: auth, body: { url } }, env(impl));

describe('URL rules', () => {
  it('allows only WordPress uploads on the two known hosts', () => {
    expect(isAllowedWpUploadUrl('https://www.thedigital-librarian.com/wp-content/uploads/2021/03/a.png')).toBe(true);
    expect(isAllowedWpUploadUrl('https://slyvester.havischools.com/wp-content/uploads/2021/03/a.png')).toBe(true);
    expect(isAllowedWpUploadUrl('https://evil.example/wp-content/uploads/a.png')).toBe(false);
    expect(isAllowedWpUploadUrl('https://slyvester.havischools.com/wp-admin/a.png')).toBe(false);
    expect(isAllowedWpUploadUrl('https://slyvester.havischools.com/wp-content/uploads/../../etc/passwd')).toBe(false);
    expect(isAllowedWpUploadUrl('https://slyvester.havischools.com/wp-content/uploads/%2e%2e/x.png')).toBe(false);
    expect(isAllowedWpUploadUrl('https://user:pw@slyvester.havischools.com/wp-content/uploads/a.png')).toBe(false);
    expect(isAllowedWpUploadUrl('https://slyvester.havischools.com:8443/wp-content/uploads/a.png')).toBe(false);
    expect(isAllowedWpUploadUrl('file:///wp-content/uploads/a.png')).toBe(false);
  });

  it('tries the site, then the mirror, then the full-size original', () => {
    expect(originalSizePath('/wp-content/uploads/2021/03/photo-300x200.jpg')).toBe('/wp-content/uploads/2021/03/photo.jpg');
    expect(candidateUrls('https://www.thedigital-librarian.com/wp-content/uploads/2021/03/photo-300x200.jpg')).toEqual([
      'https://www.thedigital-librarian.com/wp-content/uploads/2021/03/photo-300x200.jpg',
      'https://slyvester.havischools.com/wp-content/uploads/2021/03/photo-300x200.jpg',
      'https://www.thedigital-librarian.com/wp-content/uploads/2021/03/photo.jpg',
      'https://slyvester.havischools.com/wp-content/uploads/2021/03/photo.jpg',
      'https://web.archive.org/web/2id_/https://thedigital-librarian.com/wp-content/uploads/2021/03/photo-300x200.jpg',
      'https://web.archive.org/web/2id_/https://thedigital-librarian.com/wp-content/uploads/2021/03/photo.jpg',
    ]);
  });

  it('builds a stable, safe storage path', () => {
    expect(storagePathFor('https://slyvester.havischools.com/wp-content/uploads/2021/03/My%20Photo%20(1).PNG'))
      .toBe('wp-media/2021/03/my-photo-1-.png');
    expect(storagePathFor('https://slyvester.havischools.com/wp-content/uploads/logo.png')).toBe('wp-media/logo.png');
  });

  it('checks file signatures', () => {
    expect(sniffMatches('image/png', PNG)).toBe(true);
    expect(sniffMatches('image/jpeg', JPG)).toBe(true);
    expect(sniffMatches('application/pdf', PDF)).toBe(true);
    expect(sniffMatches('image/png', HTML)).toBe(false);
  });
});

describe('handleImportMedia', () => {
  const live = 'https://www.thedigital-librarian.com/wp-content/uploads/2021/03/a.png';
  const mirror = 'https://slyvester.havischools.com/wp-content/uploads/2021/03/a.png';

  it('rejects requests without an admin session', async () => {
    const noToken = fakeFetch({});
    expect((await run(noToken.impl, live, '')).status).toBe(401);
    expect(noToken.calls).toHaveLength(0);

    const expired = fakeFetch({ [`${SUPA}/auth/v1/user`]: { status: 401, body: {} } });
    expect((await run(expired.impl, live)).status).toBe(401);

    const editor = fakeFetch({ [`${SUPA}/auth/v1/user`]: { status: 200, body: { app_metadata: { role: 'editor' } } } });
    const res = await run(editor.impl, live);
    expect(res.status).toBe(403);
    expect(editor.calls.map(c => c.url)).toEqual([`${SUPA}/auth/v1/user`]);
  });

  it('refuses URLs outside the allow-list without fetching them', async () => {
    const f = fakeFetch({ [`${SUPA}/auth/v1/user`]: adminAuth });
    const res = await run(f.impl, 'http://169.254.169.254/wp-content/uploads/a.png');
    expect(res.status).toBe(400);
    expect(f.calls).toHaveLength(1);
  });

  it('falls back to the mirror when the live site returns an HTML page', async () => {
    const f = fakeFetch({
      [`${SUPA}/auth/v1/user`]: adminAuth,
      [live]: { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, body: HTML },
      [mirror]: { status: 200, headers: { 'content-type': 'image/png' }, body: PNG },
      [uploadUrl('wp-media/2021/03/a.png')]: { status: 200, body: { Key: 'media/wp-media/2021/03/a.png' } },
    });
    const res = await run(f.impl, live);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      ok: true,
      url: `${SUPA}/storage/v1/object/public/media/wp-media/2021/03/a.png`,
      source: mirror,
      reused: false,
      bytes: PNG.byteLength,
    });
    const upload = f.calls.find(c => c.url === uploadUrl('wp-media/2021/03/a.png'))!;
    expect(upload.init.method).toBe('POST');
    expect(upload.init.headers.Authorization).toBe('Bearer tok'); // the admin's own token: RLS still applies
    expect(upload.init.headers['x-upsert']).toBe('false');
  });

  it('reuses a file that was imported before (no duplicate upload)', async () => {
    const f = fakeFetch({
      [`${SUPA}/auth/v1/user`]: adminAuth,
      [live]: { status: 200, headers: { 'content-type': 'image/png' }, body: PNG },
      [uploadUrl('wp-media/2021/03/a.png')]: { status: 400, body: { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' } },
    });
    const res = await run(f.impl, live);
    expect(res.body).toMatchObject({ ok: true, reused: true });
  });

  it('uses the full-size original when the resized copy is missing everywhere', async () => {
    const resized = 'https://slyvester.havischools.com/wp-content/uploads/2021/03/a-300x200.png';
    const f = fakeFetch({
      [`${SUPA}/auth/v1/user`]: adminAuth,
      [mirror]: { status: 200, headers: { 'content-type': 'image/png' }, body: PNG },
      [uploadUrl('wp-media/2021/03/a.png')]: { status: 200, body: {} },
    });
    const res = await run(f.impl, resized);
    expect(res.body).toMatchObject({ ok: true, source: mirror });
  });

  it('reports a clear reason when the image cannot be recovered', async () => {
    const f = fakeFetch({
      [`${SUPA}/auth/v1/user`]: adminAuth,
      // The live site answers missing files with its HTML app page and status 200.
      [live]: { status: 200, headers: { 'content-type': 'text/html' }, body: HTML },
    });
    const res = await run(f.impl, live);
    expect(res.status).toBe(404);
    expect((res.body as any).error).toMatch(/Image not recovered/);
    expect((res.body as any).error).toMatch(/not found \(HTTP 404\)/);
    expect((res.body as any).error).toMatch(/web page instead of a file/);
    expect(f.calls.some(c => c.url.includes('/storage/'))).toBe(false);
  });

  it('rejects files whose content does not match the declared type', async () => {
    const f = fakeFetch({
      [`${SUPA}/auth/v1/user`]: adminAuth,
      [live]: { status: 200, headers: { 'content-type': 'image/png' }, body: HTML },
      [mirror]: { status: 200, headers: { 'content-type': 'image/svg+xml' }, body: '<svg/>' },
    });
    const res = await run(f.impl, live);
    expect(res.status).toBe(404);
    expect((res.body as any).error).toMatch(/not a valid PNG/);
    expect((res.body as any).error).toMatch(/unsupported file type \(image\/svg\+xml\)/);
  });

  it('follows redirects only to allowed hosts', async () => {
    const f = fakeFetch({
      [`${SUPA}/auth/v1/user`]: adminAuth,
      [live]: { status: 301, headers: { location: 'https://evil.example/a.png' } },
      [mirror]: { status: 302, headers: { location: '/wp-content/uploads/2021/03/a-new.png' } },
      ['https://slyvester.havischools.com/wp-content/uploads/2021/03/a-new.png']: { status: 200, headers: { 'content-type': 'image/png' }, body: PNG },
      [uploadUrl('wp-media/2021/03/a-new.png')]: { status: 200, body: {} },
    });
    const res = await run(f.impl, live);
    expect(res.body).toMatchObject({ ok: true, path: 'wp-media/2021/03/a-new.png' });
    expect(f.calls.some(c => c.url.startsWith('https://evil.example'))).toBe(false);
  });

  it('rejects oversized files by declared length', async () => {
    const f = fakeFetch({
      [`${SUPA}/auth/v1/user`]: adminAuth,
      [live]: { status: 200, headers: { 'content-type': 'image/png', 'content-length': String(20 * 1024 * 1024) }, body: PNG },
    });
    const res = await run(f.impl, live);
    expect((res.body as any).error).toMatch(/larger than 15 MB/);
  });

  it('reports a Storage permission refusal', async () => {
    const f = fakeFetch({
      [`${SUPA}/auth/v1/user`]: adminAuth,
      [live]: { status: 200, headers: { 'content-type': 'image/png' }, body: PNG },
      [uploadUrl('wp-media/2021/03/a.png')]: { status: 400, body: { message: 'new row violates row-level security policy' } },
    });
    const res = await run(f.impl, live);
    expect(res.status).toBe(403);
  });

  it('fails clearly when the server is not configured', async () => {
    const f = fakeFetch({});
    const res = await handleImportMedia({ authorization: 'Bearer t', body: { url: live } }, { supabaseUrl: '', supabaseKey: '', fetchImpl: f.impl });
    expect(res.status).toBe(500);
  });

  it('falls back to the Internet Archive copy when the site and the mirror both lack the file', async () => {
    const f = fakeFetch({
      [`${SUPA}/auth/v1/user`]: adminAuth,
      [live]: { status: 200, headers: { 'content-type': 'text/html' }, body: HTML },
      ['https://web.archive.org/web/2id_/https://thedigital-librarian.com/wp-content/uploads/2021/03/a.png']:
        { status: 302, headers: { location: 'https://web.archive.org/web/20250312101010id_/https://thedigital-librarian.com/wp-content/uploads/2021/03/a.png' } },
      ['https://web.archive.org/web/20250312101010id_/https://thedigital-librarian.com/wp-content/uploads/2021/03/a.png']:
        { status: 200, headers: { 'content-type': 'image/png' }, body: PNG },
      [uploadUrl('wp-media/2021/03/a.png')]: { status: 200, body: {} },
    });
    const res = await run(f.impl, live);
    // stored under the ORIGINAL upload path, so later imports reuse it (no duplicates)
    expect(res.body).toMatchObject({ ok: true, path: 'wp-media/2021/03/a.png' });
    expect((res.body as any).source).toMatch(/^https:\/\/web\.archive\.org\/web\/20250312101010id_\//);
  });

  it('refuses Archive redirects that leave the allowed upload files', async () => {
    const f = fakeFetch({
      [`${SUPA}/auth/v1/user`]: adminAuth,
      ['https://web.archive.org/web/2id_/https://thedigital-librarian.com/wp-content/uploads/2021/03/a.png']:
        { status: 302, headers: { location: 'https://web.archive.org/web/2025id_/https://evil.example/a.png' } },
    });
    const res = await run(f.impl, live);
    expect(res.status).toBe(404);
    expect(f.calls.some(c => c.url.includes('evil.example'))).toBe(false);
  });

  it('only accepts raw Archive copies of allowed upload URLs', () => {
    expect(archivedOriginal('https://web.archive.org/web/20250101id_/https://thedigital-librarian.com/wp-content/uploads/2025/01/x.png'))
      .toBe('https://thedigital-librarian.com/wp-content/uploads/2025/01/x.png');
    expect(archivedOriginal('https://web.archive.org/web/20250101/https://thedigital-librarian.com/wp-content/uploads/x.png')).toBeNull(); // not raw
    expect(archivedOriginal('https://web.archive.org/web/20250101id_/https://evil.example/wp-content/uploads/x.png')).toBeNull();
    expect(archivedOriginal('https://web.archive.org/web/20250101id_/https://thedigital-librarian.com/wp-admin/x.png')).toBeNull();
  });
});
