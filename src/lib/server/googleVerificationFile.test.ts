// @vitest-environment node
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Google Search Console ownership (client's account). Google re-checks this file, so it
 * must stay in public/ unchanged and be served as a file at the site root. Vercel serves
 * files before rewrites, but redirects and clean-URL settings are applied before files.
 */
const repo = path.resolve(__dirname, '../../..');
const name = 'googled28250957bd2deae.html';

describe('Google Search Console verification file', () => {
  it('is in public/ with its original content', () => {
    expect(fs.readFileSync(path.join(repo, 'public', name), 'utf8')).toBe(`google-site-verification: ${name}`);
  });

  it('is not moved by the Vercel URL settings', () => {
    const config = JSON.parse(fs.readFileSync(path.join(repo, 'vercel.json'), 'utf8'));
    expect(config.cleanUrls).toBeFalsy(); // would 308 the ".html" address
    expect(config.trailingSlash).toBeUndefined();
    for (const r of config.redirects ?? []) expect(new RegExp(`^${r.source}$`).test(`/${name}`)).toBe(false);
  });
});
