import { describe, it, expect, vi } from 'vitest';
import {
  collectMediaUrls,
  importWpMedia,
  rewriteContent,
  rewriteUrl,
  mediaKey,
  registerRecoveredMedia,
  extractInlineImages,
} from './wpMediaImport';

const A = 'https://www.thedigital-librarian.com/wp-content/uploads/2021/03/a-300x200.jpg';
const A_NOWWW = 'http://thedigital-librarian.com/wp-content/uploads/2021/03/a-300x200.jpg?ver=2';
const B = 'https://slyvester.havischools.com/wp-content/uploads/2020/01/b.png';
const PDF = 'https://www.thedigital-librarian.com/wp-content/uploads/2020/01/guide.pdf';
const NEW_A = 'https://proj.supabase.co/storage/v1/object/public/media/wp-media/2021/03/a-300x200.jpg';

describe('collectMediaUrls', () => {
  it('finds the featured image, inline images and linked uploads only', () => {
    const urls = collectMediaUrls({
      featured_image: B,
      content: `<p><img src="${A}" srcset="${A} 300w"><a href="${PDF}">Guide</a>
        <a href="https://example.com/x.png">external</a><img src="https://images.unsplash.com/p.jpg">
        <a href="https://www.thedigital-librarian.com/about/">page</a><img src="${B}"></p>`,
    });
    expect(urls).toEqual([B, A, PDF]);
  });
});

describe('rewriteContent', () => {
  it('replaces recovered images and links and drops stale srcset', () => {
    const map = new Map([[mediaKey(A), NEW_A]]);
    const html = `<figure><a href="${A_NOWWW}"><img class="wp-image-5" src="${A}" srcset="${A} 300w, x 600w" sizes="(max-width: 300px)" alt="Alt"></a></figure><img src="${B}">`;
    const out = rewriteContent(html, map);
    expect(out).toContain(`src="${NEW_A}"`);
    expect(out).toContain(`href="${NEW_A}"`);
    expect(out).not.toContain('srcset');
    expect(out).not.toContain('sizes=');
    expect(out).toContain('alt="Alt"');
    expect(out).toContain(`src="${B}"`); // not recovered: original address kept
  });

  it('leaves content untouched when nothing was recovered', () => {
    const html = `<p><img src="${B}" srcset="${B} 1x"></p>`;
    expect(rewriteContent(html, new Map())).toBe(html);
  });

  it('rewrites the featured image', () => {
    const map = new Map([[mediaKey(A), NEW_A]]);
    expect(rewriteUrl(A_NOWWW, map)).toBe(NEW_A);
    expect(rewriteUrl(B, map)).toBe(B);
    expect(rewriteUrl('', map)).toBe('');
  });
});

describe('importWpMedia', () => {
  const ok = (url: string) => ({
    ok: true, status: 200,
    json: async () => ({ ok: true, url: `NEW:${url.split('/').pop()}`, path: 'p', contentType: 'image/png', bytes: 10, reused: false }),
  });

  it('copies each file once, even when used by several articles', async () => {
    const fetchImpl = vi.fn(async (_u: string, init: any) => ok(JSON.parse(init.body).url)) as any;
    const progress: number[] = [];
    const report = await importWpMedia([A, A_NOWWW, B, A], {
      fetchImpl, getToken: async () => 'tok', onProgress: d => progress.push(d),
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[0][1].headers.Authorization).toBe('Bearer tok');
    expect(report.map.get(mediaKey(A_NOWWW))).toBe('NEW:a-300x200.jpg');
    expect(report.failed).toEqual([]);
    expect(progress.sort()).toEqual([1, 2]);
  });

  it('reports failures without stopping the others', async () => {
    const fetchImpl = vi.fn(async (_u: string, init: any) => {
      const url = JSON.parse(init.body).url;
      if (url === B) return { ok: false, status: 404, json: async () => ({ ok: false, error: 'Image not recovered. not found' }) };
      if (url === PDF) throw new Error('network');
      return ok(url);
    }) as any;
    const report = await importWpMedia([A, B, PDF], { fetchImpl, getToken: async () => 'tok' });
    expect(report.recovered.map(r => r.original)).toEqual([A]);
    expect(report.failed).toEqual(expect.arrayContaining([
      { url: B, error: 'Image not recovered. not found' },
      { url: PDF, error: 'Could not reach the media import service.' },
    ]));
  });

  it('does nothing without an admin session', async () => {
    const fetchImpl = vi.fn() as any;
    const report = await importWpMedia([A], { fetchImpl, getToken: async () => null });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(report.failed[0].error).toMatch(/Not signed in/);
  });
});

describe('registerRecoveredMedia', () => {
  it('adds new files to the Media Library and skips ones already listed', async () => {
    const saved: any[] = [];
    const store = {
      getMediaItems: async () => [{ file_url: 'https://s/existing.png' }],
      saveMediaItem: async (m: any) => { saved.push(m); },
    };
    const added = await registerRecoveredMedia([
      { original: A, url: 'https://s/existing.png', path: 'wp-media/existing.png', contentType: 'image/png', bytes: 1, reused: true },
      { original: PDF, url: 'https://s/guide.pdf', path: 'wp-media/2020/01/guide.pdf', contentType: 'application/pdf', bytes: 2048, reused: false },
    ], store);
    expect(added).toBe(1);
    expect(saved[0]).toMatchObject({ file_name: 'guide.pdf', title: 'guide', file_type: 'pdf', file_size: '2.0 KB' });
    expect(saved[0].id).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('extractInlineImages', () => {
  const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const html = `<p>a</p><img src="data:image/png;base64,${PNG}" alt="one"><img src="data:image/png;base64,${PNG}" alt="same again"><img src="data:image/svg+xml;base64,PHN2Zy8+" alt="svg">`;

  it('uploads each distinct embedded image once and links to it', async () => {
    const uploads: string[] = [];
    const upload = async (path: string, data: Uint8Array, type: string) => {
      uploads.push(`${path}|${type}|${data.byteLength}`);
      return `https://cdn.test/${path}`;
    };
    const { html: out, report } = await extractInlineImages(html, upload);
    expect(uploads).toHaveLength(1);
    expect(uploads[0]).toMatch(/^wp-media\/inline\/[0-9a-f]{24}\.png\|image\/png\|\d+$/);
    expect(report.replaced).toBe(2);
    expect(out).not.toContain('data:image/png');
    expect(out.match(/https:\/\/cdn\.test\/wp-media\/inline\//g)).toHaveLength(2);
    expect(out).toContain('alt="one"');
    expect(report.failed).toEqual([{ url: 'embedded image (image/svg+xml)', error: 'unsupported embedded image type' }]);
  });

  it('keeps the image and reports it when the upload fails', async () => {
    const { html: out, report } = await extractInlineImages(html, async () => { throw new Error('denied'); });
    expect(report.replaced).toBe(0);
    expect(out).toBe(html);
    expect(report.failed[0].error).toBe('upload failed: denied');
  });

  it('leaves content without embedded images untouched', async () => {
    const plain = '<p><img src="https://example.com/a.png"></p>';
    expect((await extractInlineImages(plain, async () => 'x')).html).toBe(plain);
  });
});

describe('collectMediaUrls with damaged links', () => {
  it('ignores malformed links instead of failing the whole import', () => {
    const urls = collectMediaUrls({ content: `<a href="http://">broken</a><a href="https://[bad">bad</a><a href="${PDF}">ok</a>` });
    expect(urls).toEqual([PDF]);
  });
});
