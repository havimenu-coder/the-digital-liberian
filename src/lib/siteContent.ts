/**
 * Website content blocks: public reading (published only), admin preview of drafts,
 * and the admin publishing workflow (draft -> publish -> unpublish, history, restore).
 *
 * If the database cannot be reached, visitors see the last published content this
 * browser has seen (kept locally, published content only), then the built-in text.
 * Drafts are only read for a signed-in administrator who opened a page with ?preview=draft.
 */
import { useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from './supabase';
import { CONTENT_SECTIONS, SectionDef, SectionValues, mergeSection, sectionByKey } from '../content/registry';

type StoredMap = Record<string, Record<string, unknown>>;

const CACHE_KEY = 'thedl_published_content_v1';
const LOCAL_KEY = 'thedl_site_content_v1'; // local (no Supabase) mode store
export const CONTENT_EVENT = 'thedl_content_update';

const readJson = <T,>(key: string, fallback: T): T => {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) as T : fallback; } catch { return fallback; }
};
const writeJson = (key: string, value: unknown) => {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked: ignore */ }
};

export const isPreviewRequested = () => {
  try { return new URLSearchParams(window.location.search).get('preview') === 'draft'; } catch { return false; }
};

async function isAdminSession(): Promise<boolean> {
  if (!supabase) return false;
  const { data } = await supabase.auth.getSession();
  return data.session?.user?.app_metadata?.role === 'admin';
}

let publishedPromise: Promise<StoredMap> | null = null;

/** All published sections in one request (small), shared by every component on the page. */
export function loadPublishedContent(force = false): Promise<StoredMap> {
  if (publishedPromise && !force) return publishedPromise;
  publishedPromise = (async () => {
    if (!isSupabaseConfigured || !supabase) {
      const local = readJson<Record<string, { published?: Record<string, unknown> }>>(LOCAL_KEY, {});
      return Object.fromEntries(Object.entries(local).filter(([, v]) => v.published).map(([k, v]) => [k, v.published!]));
    }
    try {
      const { data, error } = await supabase.from('site_content_published').select('key,published');
      if (error) throw error;
      const map: StoredMap = Object.fromEntries((data ?? []).map((r: any) => [r.key, r.published]));
      writeJson(CACHE_KEY, map); // last-known published content for outages
      return map;
    } catch {
      return readJson<StoredMap>(CACHE_KEY, {}); // database unavailable: last-known published, else built-in text
    }
  })();
  return publishedPromise;
}

async function loadDraftContent(): Promise<StoredMap> {
  if (!isSupabaseConfigured || !supabase) {
    const local = readJson<Record<string, { draft?: Record<string, unknown> }>>(LOCAL_KEY, {});
    return Object.fromEntries(Object.entries(local).filter(([, v]) => v.draft).map(([k, v]) => [k, v.draft!]));
  }
  if (!(await isAdminSession())) return {};
  const { data } = await supabase.from('site_content').select('key,draft');
  return Object.fromEntries((data ?? []).filter((r: any) => r.draft).map((r: any) => [r.key, r.draft]));
}

/** Values for one section: built-in defaults, overridden by published (or, in preview, draft) content. */
export function useContent(key: string): SectionValues {
  const def = sectionByKey(key);
  if (!def) throw new Error(`Unknown content section: ${key}`);
  const [values, setValues] = useState<SectionValues>(() => mergeSection(def, readJson<StoredMap>(CACHE_KEY, {})[key]));
  useEffect(() => {
    let active = true;
    const load = async (force = false) => {
      const published = await loadPublishedContent(force);
      let stored: unknown = published[key];
      if (isPreviewRequested()) {
        const drafts = await loadDraftContent();
        if (drafts[key]) stored = drafts[key];
      }
      if (active) setValues(mergeSection(def, stored));
    };
    load();
    const onUpdate = () => load(true);
    window.addEventListener(CONTENT_EVENT, onUpdate);
    return () => { active = false; window.removeEventListener(CONTENT_EVENT, onUpdate); };
  }, [key]);
  return values;
}

// ---------------------------------------------------------------------------
// Admin workflow
// ---------------------------------------------------------------------------

export interface ContentEntry {
  key: string;
  draft: Record<string, unknown> | null;
  published: Record<string, unknown> | null;
  draft_updated_at?: string | null;
  published_at?: string | null;
}

export interface ContentRevision {
  id: string;
  entity_key: string;
  action: 'publish' | 'unpublish' | 'restore' | 'save_draft';
  snapshot: Record<string, unknown> | null;
  created_at: string;
}

export type SectionStatus = 'built-in' | 'published' | 'draft' | 'published-with-draft';

export function sectionStatus(entry?: ContentEntry | null): SectionStatus {
  if (!entry) return 'built-in';
  const hasDraft = entry.draft && JSON.stringify(entry.draft) !== JSON.stringify(entry.published);
  if (entry.published) return hasDraft ? 'published-with-draft' : 'published';
  return entry.draft ? 'draft' : 'built-in';
}

const now = () => new Date().toISOString();
const fail = (action: string, msg: string) => new Error(`Failed to ${action}: ${msg}`);
const notifyChange = () => { publishedPromise = null; window.dispatchEvent(new CustomEvent(CONTENT_EVENT)); };

/** Only fields defined for the section are stored (no stray data). */
export function cleanValues(def: SectionDef, values: Record<string, unknown>): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const f of def.fields) {
    const v = values[f.name];
    if (f.type === 'list') out[f.name] = (Array.isArray(v) ? v : []).map(x => String(x ?? '').trim()).filter(Boolean);
    else out[f.name] = String(v ?? '').trim();
    if (f.type === 'url' && out[f.name] && !/^(https:\/\/|\/(?!\/)|mailto:|tel:)/i.test(out[f.name] as string)) {
      throw fail('save', `"${f.label}" must start with https://, /, mailto: or tel:`);
    }
  }
  return out;
}

export async function getContentEntries(): Promise<Record<string, ContentEntry>> {
  if (!isSupabaseConfigured || !supabase) return readJson<Record<string, ContentEntry>>(LOCAL_KEY, {});
  const { data, error } = await supabase.from('site_content').select('key,draft,published,draft_updated_at,published_at');
  if (error) throw fail('load website content', /site_content/.test(error.message) && /does not exist|schema cache/.test(error.message)
    ? 'the website-content tables have not been created yet (Stage 2 database step).' : error.message);
  return Object.fromEntries((data ?? []).map((r: any) => [r.key, r as ContentEntry]));
}

async function addRevision(key: string, action: ContentRevision['action'], snapshot: unknown) {
  if (!isSupabaseConfigured || !supabase) {
    const all = readJson<ContentRevision[]>(LOCAL_KEY + '_history', []);
    all.unshift({ id: crypto.randomUUID(), entity_key: key, action, snapshot: snapshot as any, created_at: now() });
    writeJson(LOCAL_KEY + '_history', all.slice(0, 500));
    return;
  }
  const { error } = await supabase.from('content_revisions').insert({ entity: 'site_content', entity_key: key, action, snapshot });
  if (error) throw fail('record history', error.message);
}

async function upsertEntry(entry: ContentEntry) {
  if (!isSupabaseConfigured || !supabase) {
    const all = readJson<Record<string, ContentEntry>>(LOCAL_KEY, {});
    all[entry.key] = entry;
    writeJson(LOCAL_KEY, all);
    return;
  }
  const { error } = await supabase.from('site_content').upsert(entry, { onConflict: 'key' });
  if (error) throw fail('save website content', error.message);
}

export async function saveContentDraft(key: string, values: Record<string, unknown>): Promise<void> {
  const def = sectionByKey(key);
  if (!def) throw fail('save', `unknown section ${key}`);
  const current = (await getContentEntries())[key];
  await upsertEntry({ key, draft: cleanValues(def, values), published: current?.published ?? null, draft_updated_at: now(), published_at: current?.published_at ?? null });
  notifyChange();
}

/** Publishes the draft; the previously published version is kept in the history. */
export async function publishContent(key: string): Promise<void> {
  const current = (await getContentEntries())[key];
  if (!current?.draft) throw fail('publish', 'there is no draft to publish. Save a draft first.');
  await addRevision(key, 'publish', current.published); // what was live before
  await upsertEntry({ ...current, published: current.draft, published_at: now() });
  notifyChange();
}

/** Stops showing the published version: visitors see the built-in text again. The draft is kept. */
export async function unpublishContent(key: string): Promise<void> {
  const current = (await getContentEntries())[key];
  if (!current?.published) throw fail('unpublish', 'this section is not published.');
  await addRevision(key, 'unpublish', current.published);
  await upsertEntry({ ...current, draft: current.draft ?? current.published, published: null, published_at: null });
  notifyChange();
}

export async function getContentHistory(key: string): Promise<ContentRevision[]> {
  if (!isSupabaseConfigured || !supabase) return readJson<ContentRevision[]>(LOCAL_KEY + '_history', []).filter(r => r.entity_key === key);
  const { data, error } = await supabase.from('content_revisions').select('id,entity_key,action,snapshot,created_at')
    .eq('entity', 'site_content').eq('entity_key', key).order('created_at', { ascending: false }).limit(50);
  if (error) throw fail('load history', error.message);
  return (data ?? []) as ContentRevision[];
}

/** Copies an earlier version into the draft (not live until published). */
export async function restoreRevision(key: string, revision: ContentRevision): Promise<void> {
  const def = sectionByKey(key);
  if (!def) throw fail('restore', `unknown section ${key}`);
  const current = (await getContentEntries())[key];
  await addRevision(key, 'restore', current?.draft ?? null);
  const draft = revision.snapshot ? cleanValues(def, mergeSection(def, revision.snapshot)) : { ...def.defaults };
  await upsertEntry({ key, draft, published: current?.published ?? null, draft_updated_at: now(), published_at: current?.published_at ?? null });
  notifyChange();
}

export { CONTENT_SECTIONS };
