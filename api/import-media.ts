// Vercel Function: POST /api/import-media  { url }  (Authorization: Bearer <admin access token>)
// Copies one WordPress upload into the Supabase 'media' bucket. See src/lib/server/importMediaCore.ts.
import { handleImportMedia } from '../src/lib/server/importMediaCore';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

export async function POST(request: Request): Promise<Response> {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    return json(400, { ok: false, error: 'Request body must be JSON.' });
  }
  const result = await handleImportMedia(
    { authorization: request.headers.get('authorization'), body },
    {
      supabaseUrl: (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').replace(/\/+$/, ''),
      supabaseKey: process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '',
      fetchImpl: fetch as any,
    }
  );
  return json(result.status, result.body);
}

export function GET(): Response {
  return json(405, { ok: false, error: 'Use POST.' });
}
