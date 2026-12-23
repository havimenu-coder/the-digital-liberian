// Vercel Function: serves every page address (vercel.json rewrites non-file requests here).
// Adds the page's own title, description, canonical URL, sharing tags and structured data
// to the app's HTML, returns real 404s for unknown addresses and performs redirects.
// Imports use ".js" extensions (ES modules on Vercel; see src/lib/server/vercelFunction.test.ts).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolvePage, siteVerification, cacheHeader, PageDeps } from '../src/lib/server/pageCore.js';
import { injectHead } from '../src/lib/seo/routes.js';

/** On Vercel the build stores the app page as dist/_app.html (see vite.config.ts). */
const TEMPLATE_FILES = ['_app.html', 'index.html'];
let template: string | null = null;

function loadTemplate(): string | null {
  if (template) return template;
  const here = path.dirname(fileURLToPath(import.meta.url));
  for (const dir of [path.join(process.cwd(), 'dist'), path.join(here, '..', 'dist')]) {
    for (const name of TEMPLATE_FILES) {
      try {
        const html = fs.readFileSync(path.join(dir, name), 'utf8');
        if (html.includes('</head>')) return (template = html);
      } catch { /* try the next location */ }
    }
  }
  return null;
}

const deps = (): PageDeps => ({
  supabaseUrl: (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').replace(/\/+$/, ''),
  supabaseKey: process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '',
  fetchImpl: fetch as any,
});

async function handle(request: Request, withBody: boolean): Promise<Response> {
  const url = new URL(request.url);
  if (url.searchParams.has('__health')) {
    return new Response(JSON.stringify({ ok: Boolean(loadTemplate()), template: Boolean(loadTemplate()), configured: Boolean(deps().supabaseUrl && deps().supabaseKey) }), {
      status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }
  const pagePath = url.searchParams.get('path') || url.pathname;
  const html = loadTemplate();
  if (!html) {
    return new Response('The site is temporarily unavailable. Please try again shortly.', {
      status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '30', 'Cache-Control': 'no-store' },
    });
  }

  const result = await resolvePage(pagePath, deps());
  if (result.kind === 'redirect') {
    return new Response(null, { status: result.status, headers: { Location: result.location, 'Cache-Control': cacheHeader(result.cacheSeconds) } });
  }
  const headers: Record<string, string> = {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': cacheHeader(result.cacheSeconds),
  };
  if (!result.meta.index) headers['X-Robots-Tag'] = 'noindex';
  const googleVerification = pagePath === '/' || pagePath === '' ? await siteVerification(deps()) : '';
  return new Response(withBody ? injectHead(html, result.meta, { googleVerification }) : null, { status: result.status, headers });
}

export function GET(request: Request): Promise<Response> {
  return handle(request, true);
}

export function HEAD(request: Request): Promise<Response> {
  return handle(request, false);
}
