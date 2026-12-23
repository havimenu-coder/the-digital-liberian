import { 
  SiteSettings, 
  Redirect,
  HomepageData, 
  Service, 
  Resource, 
  AITool, 
  BlogPost, 
  Event, 
  EventGallery,
  EventGalleryPhoto,
  Initiative, 
  Honoree, 
  TeamMember, 
  Testimonial, 
  Partner, 
  NavigationItem, 
  Page, 
  FormSubmission, 
  MediaItem 
} from '../../types';

import {
  initialSiteSettings,
  initialHomepageData,
  initialServices,
  initialAITools,
  initialResources,
  initialBlogPosts,
  initialEvents,
  initialInitiatives,
  initialHonorees,
  initialTeamMembers,
  initialTestimonials,
  initialPartners,
  initialNavigation,
  initialMediaItems
} from '../seedData';

import { supabase, isSupabaseConfigured, supabaseUrl } from '../supabase';
import { sanitizeHtml, looksLikeHtml } from '../sanitizeHtml';

// Save-time sanitization (defence in depth; rendering also sanitizes via <SafeHtml>).
// Only HTML content is touched: plain-text/markdown content is left as-is so that
// characters like "&" are not entity-encoded into the stored text.
const HTML_SECTION_TYPES = new Set(['rich_text', 'text_block']);

function sanitizeBlogPost(post: BlogPost): BlogPost {
  return looksLikeHtml(post.content) ? { ...post, content: sanitizeHtml(post.content) } : post;
}

function sanitizePage(page: Page): Page {
  if (!Array.isArray(page.sections)) return page;
  return {
    ...page,
    sections: page.sections.map(section => {
      if (!HTML_SECTION_TYPES.has(section.type) || !section.data) return section;
      const data = { ...section.data };
      if (looksLikeHtml(data.html)) data.html = sanitizeHtml(data.html);
      if (looksLikeHtml(data.content)) data.content = sanitizeHtml(data.content);
      return { ...section, data };
    })
  };
}

const STORAGE_KEYS = {
  SETTINGS: 'thedl_site_settings',
  HOMEPAGE: 'thedl_homepage_data',
  NAVIGATION: 'thedl_navigation',
  SERVICES: 'thedl_services',
  RESOURCES: 'thedl_resources',
  AI_TOOLS: 'thedl_ai_tools',
  BLOG: 'thedl_blog_posts',
  EVENTS: 'thedl_events',
  GALLERIES: 'thedl_event_galleries',
  INITIATIVES: 'thedl_initiatives',
  HONOREES: 'thedl_honorees',
  TEAM: 'thedl_team_members',
  TESTIMONIALS: 'thedl_testimonials',
  PARTNERS: 'thedl_partners',
  PAGES: 'thedl_custom_pages',
  SUBMISSIONS: 'thedl_form_submissions',
  MEDIA: 'thedl_media_items',
  REDIRECTS: 'thedl_redirects'
};

// Safe localStorage loader helper
function loadLocal<T>(key: string, fallback: T): T {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : fallback;
  } catch (e) {
    console.warn(`Error reading ${key} from localStorage:`, e);
    return fallback;
  }
}

function saveLocal<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new CustomEvent('thedl_storage_update', { detail: { key } }));
  } catch (e) {
    console.error(`Error saving ${key} to localStorage:`, e);
  }
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** True for a database-style UUID (the only id format Supabase rows use). */
export const isUuid = (value: unknown): value is string => typeof value === 'string' && UUID_PATTERN.test(value);
/** New database id for an item created in the admin dashboard or by an import. */
export const newId = (): string => crypto.randomUUID();

const TABLE_LABELS: Record<string, string> = {
  blog_posts: 'article', pages: 'page', services: 'service', resources: 'resource', events: 'event',
  initiatives: 'initiative', navigation_items: 'menu item', ai_tools: 'AI tool', team_members: 'team member',
  testimonials: 'testimonial', partners: 'partner', honorees: 'honoree', media_items: 'media item',
  form_submissions: 'submission', event_galleries: 'gallery', site_settings: 'site settings', homepage_data: 'homepage',
  redirects: 'redirect'
};

interface DbError { message: string; code?: string; details?: string | null }

/** Turns a Supabase/PostgREST error into a message an editor can act on. */
export function describeDbError(table: string, error: DbError): string {
  const label = TABLE_LABELS[table] ?? table;
  if (error.code === '23505') {
    // Column from the details ("Key (slug)=(...)"), else from the constraint name ("blog_posts_slug_key").
    const constraint = /constraint "([^"]+)"/.exec(error.message)?.[1] ?? '';
    const field = /\((\w+)\)=/.exec(error.details ?? '')?.[1]
      ?? (constraint.startsWith(`${table}_`) ? constraint.slice(table.length + 1).replace(/_(key|unique|idx)$/, '') : undefined);
    if (field === 'slug') return `another ${label} already uses this web address (slug). Choose a different slug.`;
    if (field === 'source_path') return 'a redirect for this old address already exists. Edit that redirect instead.';
    if (field === 'wp_post_id' || field === 'wp_page_id') return `this WordPress item has already been imported.`;
    return `another ${label} already has the same ${field ? field.replace(/_/g, ' ') : 'value'}.`;
  }
  if (error.code === '42501' || /row-level security|permission denied/i.test(error.message)) {
    return `your account is not allowed to change ${label}s. Sign out and sign in again as an administrator.`;
  }
  if (error.code === '23514') {
    if (table === 'redirects') return 'the old address must start with "/" and the new address must be a site path ("/...") or an https:// address.';
    return `a value is not in the allowed format (${/constraint "([^"]+)"/.exec(error.message)?.[1] ?? 'check'}).`;
  }
  if (error.code === '23502') return `a required field is empty (${/column "(\w+)"/.exec(error.message)?.[1] ?? 'unknown'}).`;
  if (error.code === '22P02' || error.code === '22007' || error.code === '22008') return `a field has an invalid value (${error.message}).`;
  return error.message;
}
const dbFailure = (action: string, table: string, error: DbError) =>
  new Error(`Failed to ${action} ${table}: ${describeDbError(table, error)}`);

// ---------------------------------------------------------------------------
// Read fallback: when Supabase cannot serve a PUBLIC read (missing table,
// network error, ...), show the built-in website content instead of failing.
// Writes and submissions never fall back - they always report their errors.
// ---------------------------------------------------------------------------
const warnedReadFailures = new Set<string>();

function builtInContentFallback<T>(source: string, reason: string, fallback: T): T {
  if (!warnedReadFailures.has(source)) {
    warnedReadFailures.add(source);
    console.warn(`[dataStore] Could not load "${source}" from Supabase (${reason}). Showing built-in content instead.`);
  }
  // Copy so callers can never mutate the shared built-in data.
  return structuredClone(fallback);
}

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

interface ReadOptions {
  /** Public content: use built-in content when the read fails (default). */
  fallbackOnError?: boolean;
}

async function getRows<T>(table: string, key: string, fallback: T[], { fallbackOnError = true }: ReadOptions = {}): Promise<T[]> {
  if (isSupabaseConfigured && supabase) {
    let result: { data: unknown; error: { message: string } | null };
    try {
      result = await supabase.from(table).select('*');
    } catch (e) {
      result = { data: null, error: { message: errorMessage(e) } };
    }
    if (result.error) {
      if (!fallbackOnError) throw new Error(`Failed to load ${table}: ${result.error.message}`);
      return builtInContentFallback(table, result.error.message, fallback);
    }
    return (result.data ?? []) as T[];
  }
  return loadLocal<T[]>(key, fallback);
}

const STRICT: ReadOptions = { fallbackOnError: false };

/** Runs a Supabase query and normalises thrown errors into `{ error }`. */
async function runQuery<D>(query: () => PromiseLike<{ data: D; error: { message: string } | null }>) {
  try {
    return await query();
  } catch (e) {
    return { data: null as D | null, error: { message: errorMessage(e) } };
  }
}

/**
 * Creates or updates one row, matched by its id. Matching by id (not slug) is what
 * lets editors rename a slug: the row is updated in place instead of colliding with
 * itself. Items without a database id (new items, legacy local ids) get a new UUID.
 */
async function saveRow<T extends { id?: string }>(
  table: string,
  key: string,
  fallback: T[],
  row: T
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const record = { ...row } as Record<string, unknown>;
    if (!isUuid(record.id)) record.id = newId();
    const { error } = await supabase.from(table).upsert(record, { onConflict: 'id' });
    if (error) throw dbFailure('save', table, error);
    window.dispatchEvent(new CustomEvent('thedl_storage_update', { detail: { key } }));
    return;
  }

  const list = [...loadLocal<T[]>(key, fallback)]; // copy: never mutate the built-in defaults
  const index = list.findIndex(item => item.id === row.id);
  if (index >= 0) list[index] = row;
  else list.push(row);
  saveLocal(key, list);
}

export interface ImportFailure { title: string; error: string }
export interface ImportResult { added: number; updated: number; skipped: number; failed: ImportFailure[] }
export type ImportProgress = (done: number, total: number, title: string) => void;

interface ImportableRow { id: string; title: string; slug: string; original_link?: string }

/**
 * Imports items (WordPress posts/pages) without ever re-saving the whole table:
 *  - an item matching an existing row (same WordPress id, original link or slug) is
 *    skipped, or - when overwrite is on - updated in place, keeping that row's id;
 *  - everything else is inserted as a new row with a new id;
 *  - duplicates inside the same import file are only imported once;
 *  - each item that fails is reported (title + reason); the rest still import.
 */
async function importItems<T extends ImportableRow>(
  table: 'blog_posts' | 'pages',
  key: string,
  items: T[],
  overwrite: boolean,
  wpIdOf: (item: T) => string | number | undefined,
  onProgress?: ImportProgress,
  localDefaults: T[] = []
): Promise<ImportResult> {
  // STRICT: in Supabase mode a failed read throws (built-in content is never treated as the
  // table's contents). localDefaults only applies to local mode with nothing saved yet, so
  // the built-in articles are kept alongside the imported ones.
  const existing = await getRows<T>(table, key, localDefaults, STRICT);
  const result: ImportResult = { added: 0, updated: 0, skipped: 0, failed: [] };
  const norm = (v: unknown) => (v === undefined || v === null || v === '' ? null : String(v).trim().toLowerCase());
  const seenInFile = new Set<string>();
  const toInsert: T[] = [];
  const toUpdate: { id: string; item: T }[] = [];

  for (const item of items) {
    const wpId = norm(wpIdOf(item));
    const fileKey = wpId ? `wp:${wpId}` : `slug:${norm(item.slug)}`;
    if (seenInFile.has(fileKey)) { result.skipped++; continue; }
    seenInFile.add(fileKey);

    const match = existing.find(row =>
      (wpId && norm(wpIdOf(row)) === wpId) ||
      (norm(item.original_link) && norm(row.original_link) === norm(item.original_link)) ||
      (norm(item.slug) && norm(row.slug) === norm(item.slug))
    );
    if (match) {
      if (overwrite) toUpdate.push({ id: match.id, item });
      else result.skipped++;
    } else {
      toInsert.push({ ...item, id: newId() });
    }
  }

  const total = toInsert.length + toUpdate.length;
  let done = 0;
  const tick = (title: string) => onProgress?.(++done, total, title);

  if (isSupabaseConfigured && supabase) {
    const client = supabase;
    for (const { id, item } of toUpdate) {
      const { id: _ignored, ...fields } = item as Record<string, unknown>;
      const { error } = await client.from(table).update(fields).eq('id', id);
      if (error) result.failed.push({ title: item.title, error: describeDbError(table, error) });
      else result.updated++;
      tick(item.title);
    }
    // Insert in small batches; if a batch fails, retry its items one by one so a single
    // bad item is reported instead of failing the whole import.
    for (let i = 0; i < toInsert.length; i += 20) {
      const chunk = toInsert.slice(i, i + 20);
      const { error } = await client.from(table).insert(chunk);
      if (!error) { result.added += chunk.length; chunk.forEach(c => tick(c.title)); continue; }
      for (const row of chunk) {
        const { error: rowError } = await client.from(table).insert(row);
        if (rowError) result.failed.push({ title: row.title, error: describeDbError(table, rowError) });
        else result.added++;
        tick(row.title);
      }
    }
    if (result.added || result.updated) {
      window.dispatchEvent(new CustomEvent('thedl_storage_update', { detail: { key } }));
    }
    return result;
  }

  const list = [...loadLocal<T[]>(key, localDefaults)]; // copy: never mutate the built-in defaults
  for (const { id, item } of toUpdate) {
    const i = list.findIndex(r => r.id === id);
    if (i >= 0) list[i] = { ...list[i], ...item, id };
    result.updated++; tick(item.title);
  }
  for (const row of toInsert) { list.unshift(row); result.added++; tick(row.title); }
  saveLocal(key, list);
  return result;
}

async function deleteRow<T extends { id?: string }>(
  table: string,
  key: string,
  fallback: T[],
  id: string
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    if (!isUuid(id)) throw new Error(`Failed to delete ${table} record: it has no database id (it may not have been saved yet).`);
    const { error } = await supabase.from(table).delete().eq('id', id);
    if (error) throw dbFailure('delete', table, error);
    window.dispatchEvent(new CustomEvent('thedl_storage_update', { detail: { key } }));
    return;
  }
  saveLocal(key, loadLocal<T[]>(key, fallback).filter(item => item.id !== id));
}

/** Object path inside this project's public 'media' bucket, or null for any other URL. */
export function mediaBucketPath(url: string | undefined | null): string | null {
  const base = supabaseUrl;
  const prefix = `${base}/storage/v1/object/public/media/`;
  if (!base || !url || !url.startsWith(prefix)) return null;
  const path = url.slice(prefix.length).split(/[?#]/)[0];
  try {
    const decoded = decodeURIComponent(path);
    return decoded && !decoded.includes('..') ? decoded : null;
  } catch {
    return null;
  }
}

export interface BulkPublishResult { requested: number; updated: number }

/**
 * Sets `published` on many rows with one update per batch of ids. Fails with a clear
 * message when nothing (or not everything) was changed, e.g. for a non-admin session,
 * where the database's row-level security silently filters the update to zero rows.
 */
async function setPublishedFlag<T extends { id: string; published?: boolean }>(
  table: 'blog_posts' | 'pages', key: string, fallback: T[], ids: string[], published: boolean
): Promise<BulkPublishResult> {
  const unique = [...new Set(ids)].filter(Boolean);
  if (unique.length === 0) return { requested: 0, updated: 0 };
  const label = TABLE_LABELS[table] ?? table;
  if (isSupabaseConfigured && supabase) {
    if (unique.some(id => !isUuid(id))) throw new Error(`Failed to update ${table}: some selected ${label}s have no database id.`);
    let updated = 0;
    for (let i = 0; i < unique.length; i += 100) {
      const chunk = unique.slice(i, i + 100);
      const { data, error } = await supabase.from(table).update({ published }).in('id', chunk).select('id');
      if (error) throw dbFailure(published ? 'publish' : 'unpublish', table, error);
      updated += (data ?? []).length;
    }
    if (updated === 0) {
      throw new Error(`Failed to ${published ? 'publish' : 'unpublish'} ${table}: nothing was changed. Your account may not be allowed to do this; sign out and sign in again as an administrator.`);
    }
    window.dispatchEvent(new CustomEvent('thedl_storage_update', { detail: { key } }));
    if (updated < unique.length) {
      throw new Error(`Only ${updated} of ${unique.length} ${label}s were ${published ? 'published' : 'unpublished'}; the others were not found. Reload the list and try again.`);
    }
    return { requested: unique.length, updated };
  }
  const list = [...loadLocal<T[]>(key, fallback)];
  let updated = 0;
  const next = list.map(row => (unique.includes(row.id) ? (updated++, { ...row, published }) : row));
  saveLocal(key, next);
  return { requested: unique.length, updated };
}

/** Columns needed by article lists (everything except the full text). */
const BLOG_SUMMARY_COLUMNS = 'id,title,slug,excerpt,featured_image,video_url,category,tags,author_name,author_role,author_avatar,published,published_at,reading_time,seo_title,seo_description';

export const dataStore = {
  // 1. Site Settings
  getSiteSettings: async (): Promise<SiteSettings> => {
    if (isSupabaseConfigured && supabase) {
      const client = supabase;
      const { data, error } = await runQuery(() => client.from('site_settings').select('*').limit(1).maybeSingle());
      if (error) return builtInContentFallback('site_settings', error.message, initialSiteSettings);
      if (data) {
        return {
          ...initialSiteSettings,
          ...data,
          social_links: { ...initialSiteSettings.social_links, ...data.social_links }
        } as SiteSettings;
      }
    }
    return loadLocal<SiteSettings>(STORAGE_KEYS.SETTINGS, initialSiteSettings);
  },

  updateSiteSettings: async (settings: SiteSettings): Promise<void> => {
    if (isSupabaseConfigured && supabase) {
      const { data: existing, error: readError } = await supabase
        .from('site_settings').select('id').limit(1).maybeSingle();
      if (readError) throw new Error(`Failed to find site settings: ${readError.message}`);
      const { error } = existing
        ? await supabase.from('site_settings').update(settings).eq('id', existing.id)
        : await supabase.from('site_settings').insert(settings);
      if (error) throw new Error(`Failed to save site settings: ${error.message}`);
      window.dispatchEvent(new CustomEvent('thedl_storage_update', { detail: { key: STORAGE_KEYS.SETTINGS } }));
      return;
    }
    saveLocal(STORAGE_KEYS.SETTINGS, settings);
  },

  // 2. Homepage Data
  getHomepageData: async (): Promise<HomepageData> => {
    if (isSupabaseConfigured && supabase) {
      const client = supabase;
      const { data, error } = await runQuery(() => client.from('homepage_data').select('*').limit(1).maybeSingle());
      if (error) return builtInContentFallback('homepage_data', error.message, initialHomepageData);
      if (data) return data as HomepageData;
    }
    const data = loadLocal<HomepageData>(STORAGE_KEYS.HOMEPAGE, initialHomepageData);
    if (data?.hero && (!data.hero.image_url || data.hero.image_url.includes('sylvester-hero.jpg') || data.hero.image_url.includes('sylvester-hero.png'))) {
      data.hero.image_url = '/images/sylvester-transparent.png';
    }
    return data;
  },

  updateHomepageData: async (data: HomepageData): Promise<void> => {
    if (isSupabaseConfigured && supabase) {
      const { data: existing, error: readError } = await supabase
        .from('homepage_data').select('id').limit(1).maybeSingle();
      if (readError) throw new Error(`Failed to find homepage data: ${readError.message}`);
      const { error } = existing
        ? await supabase.from('homepage_data').update(data).eq('id', existing.id)
        : await supabase.from('homepage_data').insert(data);
      if (error) throw new Error(`Failed to save homepage data: ${error.message}`);
      window.dispatchEvent(new CustomEvent('thedl_storage_update', { detail: { key: STORAGE_KEYS.HOMEPAGE } }));
      return;
    }
    saveLocal(STORAGE_KEYS.HOMEPAGE, data);
  },

  // 3. Navigation
  getNavigation: async (): Promise<NavigationItem[]> => {
    if (isSupabaseConfigured && supabase) {
      const client = supabase;
      const { data, error } = await runQuery(() => client.from('navigation_items').select('*').order('display_order', { ascending: true }));
      if (error) return builtInContentFallback('navigation_items', error.message, initialNavigation);
      return (data ?? []).map((item: any) => ({ ...item, order: item.display_order })) as NavigationItem[];
    }
    return loadLocal<NavigationItem[]>(STORAGE_KEYS.NAVIGATION, initialNavigation);
  },

  /**
   * STRICT (admin menu editor): a failed read throws instead of showing the built-in
   * menu, because saving that fallback would replace the real menu items.
   */
  getNavigationForAdmin: async (): Promise<NavigationItem[]> => {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('navigation_items').select('*').order('display_order', { ascending: true });
      if (error) throw dbFailure('load', 'navigation_items', error);
      return (data ?? []).map((item: any) => ({ ...item, order: item.display_order })) as NavigationItem[];
    }
    return loadLocal<NavigationItem[]>(STORAGE_KEYS.NAVIGATION, initialNavigation);
  },

  /**
   * Saves the whole menu without ever emptying it first: items are created/updated
   * by id, then only the items the editor removed are deleted. If any step fails the
   * previous menu items are still in place (never a blank menu).
   */
  updateNavigation: async (items: NavigationItem[]): Promise<void> => {
    if (isSupabaseConfigured && supabase) {
      const { data: existing, error: readError } = await supabase
        .from('navigation_items')
        .select('id, label, url, display_order, open_in_new_tab, children');
      if (readError) throw dbFailure('load', 'navigation_items', readError);
      const sameAsSaved = new Map<string, string>(
        (existing ?? []).map((r: any) => [r.id, JSON.stringify([r.label, r.url, r.display_order, Boolean(r.open_in_new_tab), r.children ?? []])])
      );

      const rows = items.map((item, index) => ({
        id: isUuid(item.id) ? item.id : newId(),
        label: item.label,
        url: item.url,
        // The list order is the menu order: numbering by position keeps 1..n with no gaps,
        // so removing an item never leaves the remaining items renumbered.
        display_order: index + 1,
        open_in_new_tab: Boolean(item.open_in_new_tab),
        children: item.children ?? []
      }));
      // Only new or edited items are written, so untouched menu items keep their timestamps.
      const changed = rows.filter(r =>
        sameAsSaved.get(r.id) !== JSON.stringify([r.label, r.url, r.display_order, r.open_in_new_tab, r.children]));
      if (changed.length) {
        const { error } = await supabase.from('navigation_items').upsert(changed, { onConflict: 'id' });
        if (error) throw dbFailure('save', 'navigation_items', error);
      }
      const keep = new Set(rows.map(r => r.id));
      const removed = (existing ?? []).map((r: { id: string }) => r.id).filter(id => !keep.has(id));
      if (removed.length) {
        const { error } = await supabase.from('navigation_items').delete().in('id', removed);
        if (error) throw dbFailure('remove items from', 'navigation_items', error);
      }
      window.dispatchEvent(new CustomEvent('thedl_storage_update', { detail: { key: STORAGE_KEYS.NAVIGATION } }));
      return;
    }
    saveLocal(STORAGE_KEYS.NAVIGATION, items);
  },

  // 4. Services
  getServices: async (): Promise<Service[]> => {
    return getRows<Service>('services', STORAGE_KEYS.SERVICES, initialServices);
  },

  updateServices: async (services: Service[]): Promise<void> => {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('services').upsert(services.map(service => {
        const row = { ...service } as Record<string, unknown>;
        if (typeof row.id === 'string' && !UUID_PATTERN.test(row.id)) delete row.id;
        return row;
      }), { onConflict: 'slug' });
      if (error) throw new Error(`Failed to update services: ${error.message}`);
      window.dispatchEvent(new CustomEvent('thedl_storage_update', { detail: { key: STORAGE_KEYS.SERVICES } }));
      return;
    }
    saveLocal(STORAGE_KEYS.SERVICES, services);
  },

  saveService: async (service: Service): Promise<void> => {
    await saveRow('services', STORAGE_KEYS.SERVICES, initialServices, service);
  },

  deleteService: async (id: string): Promise<void> => {
    await deleteRow('services', STORAGE_KEYS.SERVICES, initialServices, id);
  },

  // 5. Resources
  getResources: async (): Promise<Resource[]> => {
    return getRows<Resource>('resources', STORAGE_KEYS.RESOURCES, initialResources);
  },

  saveResource: async (resource: Resource): Promise<void> => {
    await saveRow('resources', STORAGE_KEYS.RESOURCES, initialResources, resource);
  },

  deleteResource: async (id: string): Promise<void> => {
    await deleteRow('resources', STORAGE_KEYS.RESOURCES, initialResources, id);
  },

  // 6. AI Tools Directory
  getAITools: async (): Promise<AITool[]> => {
    return getRows<AITool>('ai_tools', STORAGE_KEYS.AI_TOOLS, initialAITools);
  },

  saveAITool: async (tool: AITool): Promise<void> => {
    await saveRow('ai_tools', STORAGE_KEYS.AI_TOOLS, initialAITools, tool);
  },

  deleteAITool: async (id: string): Promise<void> => {
    await deleteRow('ai_tools', STORAGE_KEYS.AI_TOOLS, initialAITools, id);
  },

  // 7. Blog Posts
  getBlogPosts: async (): Promise<BlogPost[]> => {
    return getRows<BlogPost>('blog_posts', STORAGE_KEYS.BLOG, initialBlogPosts);
  },

  /**
   * Published articles for lists (home teaser, blog list, related articles), newest first,
   * WITHOUT the full article text: lists only need titles, excerpts and images, so this
   * keeps every visit light however many articles exist.
   */
  getBlogPostSummaries: async (): Promise<BlogPost[]> => {
    const byDate = (a: BlogPost, b: BlogPost) => String(b.published_at || '').localeCompare(String(a.published_at || ''));
    const summarise = (list: BlogPost[]) => list.filter(p => p.published).map(p => ({ ...p, content: '' })).sort(byDate);
    if (isSupabaseConfigured && supabase) {
      const client = supabase;
      const { data, error } = await runQuery(() => client.from('blog_posts')
        .select(BLOG_SUMMARY_COLUMNS)
        .eq('published', true)
        .order('published_at', { ascending: false, nullsFirst: false }));
      if (error) return summarise(builtInContentFallback('blog_posts', error.message, initialBlogPosts));
      return ((data ?? []) as unknown as BlogPost[]).map(p => ({ ...p, content: '' }));
    }
    return summarise(loadLocal<BlogPost[]>(STORAGE_KEYS.BLOG, initialBlogPosts));
  },

  /** One published article with its full text (article page). Undefined if not found or not published. */
  getPublishedBlogPostBySlug: async (slug: string): Promise<BlogPost | undefined> => {
    const wanted = String(slug || '').toLowerCase();
    if (isSupabaseConfigured && supabase) {
      const client = supabase;
      const { data, error } = await runQuery(() => client.from('blog_posts')
        .select('*').eq('published', true).eq('slug', wanted).limit(1).maybeSingle());
      if (error) {
        return builtInContentFallback('blog_posts', error.message, initialBlogPosts)
          .find(p => p.published && p.slug.toLowerCase() === wanted);
      }
      return (data as BlogPost | null) ?? undefined;
    }
    return loadLocal<BlogPost[]>(STORAGE_KEYS.BLOG, initialBlogPosts).find(p => p.published && p.slug.toLowerCase() === wanted);
  },

  /** STRICT (admin importer): duplicate checks must not run against built-in content after a failed read. */
  getBlogPostsForImport: async (): Promise<BlogPost[]> => {
    return getRows<BlogPost>('blog_posts', STORAGE_KEYS.BLOG, initialBlogPosts, STRICT);
  },

  saveBlogPost: async (post: BlogPost): Promise<void> => {
    await saveRow('blog_posts', STORAGE_KEYS.BLOG, initialBlogPosts, sanitizeBlogPost(post));
  },

  deleteBlogPost: async (id: string): Promise<void> => {
    await deleteRow('blog_posts', STORAGE_KEYS.BLOG, initialBlogPosts, id);
  },

  saveBlogPostsBatch: async (
    newPosts: BlogPost[],
    overwriteDuplicates: boolean = false,
    onProgress?: ImportProgress
  ): Promise<ImportResult> => {
    return importItems('blog_posts', STORAGE_KEYS.BLOG, newPosts.map(sanitizeBlogPost), overwriteDuplicates, p => p.wp_post_id, onProgress, initialBlogPosts);
  },

  // 8. Events
  getEvents: async (): Promise<Event[]> => {
    return getRows<Event>('events', STORAGE_KEYS.EVENTS, initialEvents);
  },

  saveEvent: async (event: Event): Promise<void> => {
    await saveRow('events', STORAGE_KEYS.EVENTS, initialEvents, event);
  },

  deleteEvent: async (id: string): Promise<void> => {
    await deleteRow('events', STORAGE_KEYS.EVENTS, initialEvents, id);
  },

  // Event photo galleries
  getEventGalleries: async (): Promise<EventGallery[]> => {
    if (isSupabaseConfigured && supabase) {
      const client = supabase;
      const { data: galleries, error } = await runQuery(() => client
        .from('event_galleries').select('*').order('event_date', { ascending: false }));
      // No built-in galleries exist, so a failed read simply shows none.
      if (error) return builtInContentFallback('event_galleries', error.message, [] as EventGallery[]);
      if (!galleries?.length) return [];

      const galleryIds = galleries.map((gallery: any) => gallery.id);
      const { data: photos, error: photoError } = await runQuery(() => client
        .from('event_gallery_photos').select('*').in('gallery_id', galleryIds)
        .order('display_order', { ascending: true }));
      if (photoError) builtInContentFallback('event_gallery_photos', photoError.message, null);

      return galleries.map((gallery: any) => ({
        ...gallery,
        photos: (photos ?? []).filter((photo: any) => photo.gallery_id === gallery.id)
      })) as EventGallery[];
    }
    return loadLocal<EventGallery[]>(STORAGE_KEYS.GALLERIES, []);
  },

  saveEventGallery: async (gallery: EventGallery): Promise<void> => {
    if (isSupabaseConfigured && supabase) {
      const galleryId = UUID_PATTERN.test(gallery.id) ? gallery.id : crypto.randomUUID();
      const { photos, ...galleryRow } = gallery;
      const { error: galleryError } = await supabase
        .from('event_galleries').upsert({ ...galleryRow, id: galleryId });
      if (galleryError) throw new Error(`Failed to save event gallery: ${galleryError.message}`);

      const { error: deleteError } = await supabase
        .from('event_gallery_photos').delete().eq('gallery_id', galleryId);
      if (deleteError) throw new Error(`Failed to replace event gallery photos: ${deleteError.message}`);

      if (photos.length) {
        const rows = photos.map((photo: EventGalleryPhoto, index) => {
          const row = {
            ...photo,
            gallery_id: galleryId,
            display_order: index + 1
          } as Record<string, unknown>;
          if (typeof row.id === 'string' && !UUID_PATTERN.test(row.id)) delete row.id;
          return row;
        });
        const { error: photoError } = await supabase.from('event_gallery_photos').insert(rows);
        if (photoError) throw new Error(`Failed to save event gallery photos: ${photoError.message}`);
      }

      window.dispatchEvent(new CustomEvent('thedl_storage_update', { detail: { key: STORAGE_KEYS.GALLERIES } }));
      return;
    }

    const galleries = loadLocal<EventGallery[]>(STORAGE_KEYS.GALLERIES, []);
    const index = galleries.findIndex(item => item.id === gallery.id);
    if (index >= 0) galleries[index] = gallery;
    else galleries.unshift(gallery);
    saveLocal(STORAGE_KEYS.GALLERIES, galleries);
  },

  deleteEventGallery: async (id: string): Promise<void> => {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('event_galleries').delete().eq('id', id);
      if (error) throw new Error(`Failed to delete event gallery: ${error.message}`);
      window.dispatchEvent(new CustomEvent('thedl_storage_update', { detail: { key: STORAGE_KEYS.GALLERIES } }));
      return;
    }
    saveLocal(STORAGE_KEYS.GALLERIES,
      loadLocal<EventGallery[]>(STORAGE_KEYS.GALLERIES, []).filter(gallery => gallery.id !== id));
  },

  // 9. Initiatives
  getInitiatives: async (): Promise<Initiative[]> => {
    return getRows<Initiative>('initiatives', STORAGE_KEYS.INITIATIVES, initialInitiatives);
  },

  saveInitiative: async (initiative: Initiative): Promise<void> => {
    await saveRow('initiatives', STORAGE_KEYS.INITIATIVES, initialInitiatives, initiative);
  },

  deleteInitiative: async (id: string): Promise<void> => {
    await deleteRow('initiatives', STORAGE_KEYS.INITIATIVES, initialInitiatives, id);
  },

  // 10. Honorees (LSA)
  getHonorees: async (): Promise<Honoree[]> => {
    return getRows<Honoree>('honorees', STORAGE_KEYS.HONOREES, initialHonorees);
  },

  saveHonoree: async (honoree: Honoree): Promise<void> => {
    await saveRow('honorees', STORAGE_KEYS.HONOREES, initialHonorees, honoree);
  },

  deleteHonoree: async (id: string): Promise<void> => {
    await deleteRow('honorees', STORAGE_KEYS.HONOREES, initialHonorees, id);
  },

  // 11. Team Members
  getTeamMembers: async (): Promise<TeamMember[]> => {
    const list = await getRows<TeamMember>('team_members', STORAGE_KEYS.TEAM, initialTeamMembers);
    if (isSupabaseConfigured) return list;
    const synced = list.map(m => {
      const seed = initialTeamMembers.find(s => s.id === m.id);
      if (seed && (!m.photo_url || m.photo_url.includes('unsplash') || m.photo_url.includes('placeholder'))) {
        return { ...m, photo_url: seed.photo_url };
      }
      return m;
    });
    return synced;
  },

  saveTeamMember: async (member: TeamMember): Promise<void> => {
    await saveRow('team_members', STORAGE_KEYS.TEAM, initialTeamMembers, member);
  },

  deleteTeamMember: async (id: string): Promise<void> => {
    await deleteRow('team_members', STORAGE_KEYS.TEAM, initialTeamMembers, id);
  },

  // 12. Testimonials
  getTestimonials: async (): Promise<Testimonial[]> => {
    return getRows<Testimonial>('testimonials', STORAGE_KEYS.TESTIMONIALS, initialTestimonials);
  },

  saveTestimonial: async (testimonial: Testimonial): Promise<void> => {
    await saveRow('testimonials', STORAGE_KEYS.TESTIMONIALS, initialTestimonials, testimonial);
  },

  deleteTestimonial: async (id: string): Promise<void> => {
    await deleteRow('testimonials', STORAGE_KEYS.TESTIMONIALS, initialTestimonials, id);
  },

  // 13. Partners
  getPartners: async (): Promise<Partner[]> => {
    return getRows<Partner>('partners', STORAGE_KEYS.PARTNERS, initialPartners);
  },

  savePartner: async (partner: Partner): Promise<void> => {
    await saveRow('partners', STORAGE_KEYS.PARTNERS, initialPartners, partner);
  },

  deletePartner: async (id: string): Promise<void> => {
    await deleteRow('partners', STORAGE_KEYS.PARTNERS, initialPartners, id);
  },

  // 14. Custom Pages (Page Builder)
  getPages: async (): Promise<Page[]> => {
    return getRows<Page>('pages', STORAGE_KEYS.PAGES, []);
  },

  /** STRICT (admin importer). */
  getPagesForImport: async (): Promise<Page[]> => {
    return getRows<Page>('pages', STORAGE_KEYS.PAGES, [], STRICT);
  },

  getPageBySlug: async (slug: string): Promise<Page | undefined> => {
    const pages = await getRows<Page>('pages', STORAGE_KEYS.PAGES, []);
    return pages.find(p => p.slug === slug);
  },

  savePage: async (page: Page): Promise<void> => {
    const now = new Date().toISOString();
    await saveRow('pages', STORAGE_KEYS.PAGES, [], {
      ...sanitizePage(page),
      created_at: page.created_at || now,
      updated_at: now
    });
  },

  deletePage: async (id: string): Promise<void> => {
    await deleteRow('pages', STORAGE_KEYS.PAGES, [], id);
  },

  savePagesBatch: async (
    newPages: Page[],
    overwriteDuplicates: boolean = false,
    onProgress?: ImportProgress
  ): Promise<ImportResult> => {
    const now = new Date().toISOString();
    const pages = newPages.map(p => ({ ...sanitizePage(p), created_at: p.created_at || now, updated_at: now }));
    return importItems('pages', STORAGE_KEYS.PAGES, pages, overwriteDuplicates, p => p.wp_page_id, onProgress);
  },

  // 15. Form Submissions
  getSubmissions: async (): Promise<FormSubmission[]> => {
    // STRICT (admin-only): a failed read must show an error, not an empty inbox.
    return getRows<FormSubmission>('form_submissions', STORAGE_KEYS.SUBMISSIONS, [], STRICT);
  },

  saveSubmission: async (submission: Omit<FormSubmission, 'id' | 'created_at' | 'status'>): Promise<FormSubmission> => {
    if (isSupabaseConfigured && supabase) {
      // Visitors may INSERT submissions but must never READ them (RLS + grants), so the
      // insert must not ask for the row back (.select()) - that would be refused and
      // every public form would fail. The id is generated here instead.
      const record = { id: newId(), ...submission, status: 'new' as const };
      const { error } = await supabase.from('form_submissions').insert(record);
      if (error) throw new Error(`Failed to submit form: ${describeDbError('form_submissions', error)}`);
      return { ...record, created_at: new Date().toISOString() };
    }

    // Never pretend a submission was saved on the live site: without Supabase,
    // localStorage would only keep it in the visitor's own browser.
    // (Local development keeps the localStorage behaviour for testing.)
    if (import.meta.env.PROD) {
      throw new Error('Form submissions are unavailable because the database is not configured.');
    }

    const list = loadLocal<FormSubmission[]>(STORAGE_KEYS.SUBMISSIONS, []);
    const newSubmission: FormSubmission = {
      ...submission,
      id: 'sub-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
      created_at: new Date().toISOString(),
      status: 'new'
    };
    list.unshift(newSubmission);
    saveLocal(STORAGE_KEYS.SUBMISSIONS, list);
    return newSubmission;
  },

  deleteSubmission: async (id: string): Promise<void> => {
    await deleteRow('form_submissions', STORAGE_KEYS.SUBMISSIONS, [], id);
  },

  updateSubmissionStatus: async (id: string, status: 'new' | 'reviewed' | 'archived'): Promise<void> => {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('form_submissions').update({ status }).eq('id', id);
      if (error) throw new Error(`Failed to update form submission: ${error.message}`);
      window.dispatchEvent(new CustomEvent('thedl_storage_update', { detail: { key: STORAGE_KEYS.SUBMISSIONS } }));
      return;
    }
    const list = loadLocal<FormSubmission[]>(STORAGE_KEYS.SUBMISSIONS, []);
    const item = list.find(s => s.id === id);
    if (item) {
      item.status = status;
      saveLocal(STORAGE_KEYS.SUBMISSIONS, list);
    }
  },

  // 16. Media Items
  getMediaItems: async (): Promise<MediaItem[]> => {
    // STRICT (admin-only): built-in placeholders must not appear as uploaded media.
    return getRows<MediaItem>('media_items', STORAGE_KEYS.MEDIA, initialMediaItems, STRICT);
  },

  saveMediaItem: async (item: MediaItem): Promise<void> => {
    if (isSupabaseConfigured && supabase) {
      const row = { ...item } as Record<string, unknown>;
      if (typeof row.id === 'string' && !UUID_PATTERN.test(row.id)) delete row.id;
      const { error } = await supabase.from('media_items').insert(row);
      if (error) throw new Error(`Failed to save media item: ${error.message}`);
      window.dispatchEvent(new CustomEvent('thedl_storage_update', { detail: { key: STORAGE_KEYS.MEDIA } }));
      return;
    }
    const list = [...loadLocal<MediaItem[]>(STORAGE_KEYS.MEDIA, initialMediaItems)];
    list.unshift(item);
    saveLocal(STORAGE_KEYS.MEDIA, list);
  },

  /**
   * Deletes a Media Library entry and, when the file lives in this project's 'media'
   * bucket, the stored file itself, so a deleted file stops being reachable at its
   * public URL. If the file cannot be removed, the entry is kept and an error is shown.
   */
  deleteMediaItem: async (id: string): Promise<void> => {
    if (isSupabaseConfigured && supabase && isUuid(id)) {
      const { data, error } = await supabase.from('media_items').select('file_url').eq('id', id).maybeSingle();
      if (error) throw dbFailure('load', 'media_items', error);
      const path = mediaBucketPath((data as { file_url?: string } | null)?.file_url);
      if (path) {
        const { error: removeError } = await supabase.storage.from('media').remove([path]);
        if (removeError) throw new Error(`Failed to delete the stored file: ${removeError.message}`);
      }
    }
    await deleteRow('media_items', STORAGE_KEYS.MEDIA, initialMediaItems, id);
  },

  // Bulk publishing (admin). Only the `published` flag changes: dates, authors, content,
  // slugs and SEO fields are untouched. Database rules allow this for administrators only.
  setBlogPostsPublished: async (ids: string[], published: boolean): Promise<BulkPublishResult> =>
    setPublishedFlag('blog_posts', STORAGE_KEYS.BLOG, initialBlogPosts, ids, published),

  setPagesPublished: async (ids: string[], published: boolean): Promise<BulkPublishResult> =>
    setPublishedFlag('pages', STORAGE_KEYS.PAGES, [], ids, published),

  // Redirects (old address -> new address), used by the server page function
  /** STRICT (admin only): a failed read shows an error rather than an empty list. */
  getRedirects: async (): Promise<Redirect[]> => {
    const list = await getRows<Redirect>('redirects', STORAGE_KEYS.REDIRECTS, [], STRICT);
    return [...list].sort((a, b) => a.source_path.localeCompare(b.source_path));
  },

  saveRedirect: async (redirect: Redirect): Promise<void> => {
    const source = normalizeRedirectSource(redirect.source_path);
    if (!source) throw new Error('Failed to save redirects: enter the old address, starting with "/".');
    const target = String(redirect.target || '').trim();
    if (!/^(\/(?!\/)\S*|https:\/\/\S+)$/.test(target)) {
      throw new Error('Failed to save redirects: the new address must be a site path ("/...") or an https:// address.');
    }
    if (normalizeRedirectSource(target) === source) {
      throw new Error('Failed to save redirects: the old and new address are the same (this would loop).');
    }
    await saveRow('redirects', STORAGE_KEYS.REDIRECTS, [], {
      ...redirect, source_path: source, target, status_code: redirect.status_code || 301, note: redirect.note || null,
    });
  },

  deleteRedirect: async (id: string): Promise<void> => {
    await deleteRow('redirects', STORAGE_KEYS.REDIRECTS, [], id);
  }
};

/**
 * Normalises an old address for the redirects table: accepts a full URL on this site
 * or a path; returns "/path" in lower case without trailing slash or query, or "" if invalid.
 */
export function normalizeRedirectSource(input: string): string {
  let v = String(input || '').trim();
  if (!v) return '';
  const m = /^https?:\/\/(?:www\.)?thedigital-librarian\.com(\/.*)?$/i.exec(v);
  if (m) v = m[1] || '/';
  if (!v.startsWith('/') || v.startsWith('//')) return '';
  v = v.split(/[?#]/)[0];
  try { v = decodeURIComponent(v); } catch { /* keep */ }
  v = v.replace(/\/{2,}/g, '/').toLowerCase();
  if (v.length > 1) v = v.replace(/\/+$/, '');
  if (/\s/.test(v) || /^\/(api|admin)(\/|$)/.test(v)) return '';
  return v;
}
