// Vercel Function: POST /api/import-media  { url }  (Authorization: Bearer <admin access token>)
// Copies one WordPress upload into the Supabase 'media' bucket. See src/lib/server/importMediaCore.ts.
//
// The ".js" extension is required: package.json sets "type": "module", and Vercel compiles
// each file separately, keeping import paths as written. Node's ES module loader does not
// add extensions, so an extensionless import crashes the function before it runs.
// (Guarded by src/lib/server/vercelFunction.test.ts.)
import { handleImportMedia } from '../src/lib/server/importMediaCore.js';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

const serverConfig = () => ({
  supabaseUrl: (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').replace(/\/+$/, ''),
  supabaseKey: process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '',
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
    { ...serverConfig(), fetchImpl: fetch as any }
  );
  return json(result.status, result.body);
}

/**
 * Health check (no sign-in needed): shows that the function loads and which Supabase
 * project it is configured for. The project id is already public in the site's code;
 * no key or other secret is returned.
 */
export function GET(): Response {
  const { supabaseUrl, supabaseKey } = serverConfig();
  const project = /^https:\/\/([a-z0-9]+)\.supabase\.co$/.exec(supabaseUrl)?.[1] ?? null;
  return json(405, {
    ok: false,
    error: 'Use POST.',
    configured: Boolean(supabaseUrl && supabaseKey),
    supabaseProject: project,
  });
}
