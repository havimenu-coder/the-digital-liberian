// Vercel Function: /sitemap.xml (vercel.json rewrite). Lists published, indexable pages only.
import { buildSitemap, PageDeps } from '../src/lib/server/pageCore.js';

const deps = (): PageDeps => ({
  supabaseUrl: (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').replace(/\/+$/, ''),
  supabaseKey: process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '',
  fetchImpl: fetch as any,
});

export async function GET(): Promise<Response> {
  const xml = await buildSitemap(deps());
  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400, stale-if-error=604800',
    },
  });
}
