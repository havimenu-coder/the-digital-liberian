import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { handleImportMedia } from './src/lib/server/importMediaCore';

/** Serves POST /api/import-media during `vite dev` / `vite preview`, like the Vercel function. */
function importMediaDevApi(env: Record<string, string>): Plugin {
  const middleware = (req: any, res: any, next: () => void) => {
    if (!req.url?.startsWith('/api/import-media')) return next();
    const send = (status: number, body: unknown) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(body));
    };
    if (req.method !== 'POST') return send(405, { ok: false, error: 'Use POST.' });
    let raw = '';
    req.on('data', (chunk: Buffer) => {
      raw += chunk;
      if (raw.length > 10_000) req.destroy();
    });
    req.on('end', async () => {
      let body: unknown = null;
      try { body = JSON.parse(raw); } catch { return send(400, { ok: false, error: 'Request body must be JSON.' }); }
      const result = await handleImportMedia(
        { authorization: req.headers.authorization, body },
        {
          supabaseUrl: (env.VITE_SUPABASE_URL || '').replace(/\/+$/, ''),
          supabaseKey: env.VITE_SUPABASE_ANON_KEY || '',
          fetchImpl: fetch as any,
        }
      );
      send(result.status, result.body);
    });
  };
  return {
    name: 'import-media-dev-api',
    configureServer(server) { server.middlewares.use(middleware); },
    configurePreviewServer(server) { server.middlewares.use(middleware); },
  };
}

/**
 * On Vercel, store the built app page as dist/_app.html instead of dist/index.html.
 * Vercel serves files before rewrites, so an index.html would bypass api/page.ts for the
 * home page; without it, every page (home included) gets its own head tags from the
 * function. Local builds keep index.html, so `vite preview` works as before.
 */
function vercelAppTemplate(): Plugin {
  let outDir = 'dist';
  return {
    name: 'vercel-app-template',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      if (!process.env.VERCEL) return;
      fs.renameSync(path.join(outDir, 'index.html'), path.join(outDir, '_app.html'));
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [react(), importMediaDevApi(env), vercelAppTemplate()],
    server: {
      host: '0.0.0.0',
      port: 3000,
      open: false
    },
    preview: {
      host: '0.0.0.0',
      port: 3000
    }
  };
});
