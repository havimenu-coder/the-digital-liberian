// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { transformSync } from 'esbuild';

/**
 * Reproduces how Vercel runs files in api/: each TypeScript file is compiled on its own
 * (no bundling, import paths kept as written) and loaded by Node's ES module loader,
 * because package.json sets "type": "module". Vitest and Vite resolve extensionless
 * imports, so without this test a missing ".js" only shows up as a crash on Vercel.
 */

const repo = path.resolve(__dirname, '../../..');
const apiDir = path.join(repo, 'api');
let outDir = '';

const relativeImports = (code: string) =>
  [...code.matchAll(/(?:import|export)\s[^'"]*?from\s*['"](\.{1,2}\/[^'"]+)['"]|import\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g)]
    .map(m => m[1] ?? m[2]);

/** Compiles one source file, then each local file it imports, into outDir (same layout). */
function compileTree(sourceFile: string, seen = new Set<string>()) {
  if (seen.has(sourceFile)) return;
  seen.add(sourceFile);
  const source = fs.readFileSync(sourceFile, 'utf8');
  const { code } = transformSync(source, { loader: 'ts', format: 'esm', target: 'node20' });
  const out = path.join(outDir, path.relative(repo, sourceFile)).replace(/\.ts$/, '.js');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, code);
  for (const spec of relativeImports(source)) {
    // A ".js" import refers to the ".ts" source next to it (TypeScript convention).
    const target = path.resolve(path.dirname(sourceFile), spec.replace(/\.js$/, '.ts'));
    if (fs.existsSync(target)) compileTree(target, seen);
  }
}

/** Loads a compiled function with plain Node (no Vite/Vitest resolver) and calls it. */
function runInNode(file: string, script: string, env: Record<string, string> = {}) {
  const url = 'file:///' + path.join(outDir, file).replace(/\\/g, '/').replace(/^\/+/, '');
  const program = `const m = await import(${JSON.stringify(url)});\n${script}`;
  const res = spawnSync(process.execPath, ['--input-type=module', '-e', program], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH ?? '', SYSTEMROOT: process.env.SYSTEMROOT ?? '', ...env },
    timeout: 20000,
  });
  return { ok: res.status === 0, out: res.stdout.trim(), err: res.stderr.trim() };
}

const functionFiles = fs.readdirSync(apiDir).filter(f => f.endsWith('.ts'));

beforeAll(() => {
  outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vercel-fn-'));
  fs.copyFileSync(path.join(repo, 'package.json'), path.join(outDir, 'package.json'));
  for (const f of functionFiles) compileTree(path.join(apiDir, f));
});

afterAll(() => {
  if (outDir) fs.rmSync(outDir, { recursive: true, force: true });
});

describe('Vercel functions load under Node ESM (as deployed)', () => {
  it('the project is an ES module package (the reason extensions matter)', () => {
    expect(JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8')).type).toBe('module');
    expect(functionFiles).toContain('import-media.ts');
  });

  for (const f of functionFiles) {
    it(`api/${f}: every local import has an explicit extension`, () => {
      const missing = relativeImports(fs.readFileSync(path.join(apiDir, f), 'utf8')).filter(s => !/\.(m?js|json)$/.test(s));
      expect(missing).toEqual([]);
    });

    it(`api/${f}: loads with Node's module loader`, () => {
      const r = runInNode(`api/${f.replace(/\.ts$/, '.js')}`, `console.log(Object.keys(m).sort().join(','));`);
      expect(r.err).toBe('');
      expect(r.ok).toBe(true);
      expect(r.out).toMatch(/POST/);
    });
  }

  it('import-media: health check reports the configured Supabase project, without secrets', () => {
    const r = runInNode('api/import-media.js', `
      const res = m.GET();
      console.log(res.status, await res.text());`, {
      VITE_SUPABASE_URL: 'https://nhoxhwmvetrtulcambbe.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'sb_publishable_test_only',
    });
    expect(r.err).toBe('');
    expect(r.out).toBe('405 {"ok":false,"error":"Use POST.","configured":true,"supabaseProject":"nhoxhwmvetrtulcambbe"}');
    expect(r.out).not.toContain('sb_publishable');
  });

  it('import-media: refuses a request without an admin sign-in (before fetching anything)', () => {
    const r = runInNode('api/import-media.js', `
      globalThis.fetch = () => { throw new Error('must not fetch without a sign-in'); };
      const res = await m.POST(new Request('https://x/api/import-media', {
        method: 'POST', body: JSON.stringify({ url: 'https://slyvester.havischools.com/wp-content/uploads/2021/05/a.png' }) }));
      console.log(res.status, await res.text());`, {
      VITE_SUPABASE_URL: 'https://nhoxhwmvetrtulcambbe.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'sb_publishable_test_only',
    });
    expect(r.err).toBe('');
    expect(r.out).toBe('401 {"ok":false,"error":"Sign in as an administrator to import media."}');
  });

  it('import-media: reports missing server configuration clearly', () => {
    const r = runInNode('api/import-media.js', `
      const res = m.GET(); console.log(await res.text());`);
    expect(r.out).toContain('"configured":false');
  });
});
