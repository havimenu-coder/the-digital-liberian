import { BlogPost, Page, PageSection } from '../types';
import { sanitizeHtml } from '../lib/sanitizeHtml';
import { convertWordPressContentToSections } from './wordpressImporter';

export interface ParsedWxrPage {
  wp_id: string;
  title: string;
  slug: string;
  content: string;
  excerpt: string;
  date: string;
  status: string;
  post_type: string;
  author: string;
  original_link: string;
  featured_image: string;
  has_featured_image: boolean;
  word_count: number;
  sections: PageSection[];
  seo_title?: string;
  seo_description?: string;
  is_duplicate?: boolean;
  duplicate_reason?: string;
  matched_existing_id?: string;
}

export interface WxrPageParseResult {
  isValidWxr: boolean;
  siteTitle: string;
  siteUrl: string;
  wxrVersion: string;
  totalItems: number;
  pagesCount: number;
  postsCount: number;
  attachmentsCount: number;
  pages: ParsedWxrPage[];
  /** Trashed / auto-draft items that were left out. */
  excludedCount?: number;
}

export interface ParsedWxrPost {
  wp_id: string;
  title: string;
  slug: string;
  content: string;
  excerpt: string;
  date: string;
  status: string;
  post_type: string;
  categories: string[];
  tags: string[];
  author: string;
  original_link: string;
  featured_image: string;
  has_featured_image: boolean;
  word_count: number;
  reading_time: string;
  /** Original SEO title/description (All in One SEO or Yoast), when the export has them. */
  seo_title?: string;
  seo_description?: string;
  is_duplicate?: boolean;
  duplicate_reason?: string;
  matched_existing_id?: string;
}

export interface WxrParseResult {
  isValidWxr: boolean;
  siteTitle: string;
  siteUrl: string;
  wxrVersion: string;
  totalItems: number;
  postsCount: number;
  pagesCount: number;
  attachmentsCount: number;
  posts: ParsedWxrPost[];
  categoriesSummary: { name: string; count: number }[];
  /** Trashed / auto-draft items that were left out. */
  excludedCount?: number;
}

/**
 * Robust extraction of text from an XML element, handling namespaces and prefixes
 */
function getXmlNodeValue(parent: Element, tag: string): string {
  const cleanTag = tag.includes(':') ? tag.split(':')[1] : tag;

  // 1. Try standard getElementsByTagName
  const elements = parent.getElementsByTagName(tag);
  if (elements.length > 0 && elements[0].textContent !== null) {
    return elements[0].textContent.trim();
  }

  // 2. Try cleanTag
  const cleanElements = parent.getElementsByTagName(cleanTag);
  if (cleanElements.length > 0 && cleanElements[0].textContent !== null) {
    return cleanElements[0].textContent.trim();
  }

  // 3. Iterate children matching localName or nodeName
  for (let i = 0; i < parent.childNodes.length; i++) {
    const node = parent.childNodes[i] as Element;
    if (node.nodeType === 1) { // ELEMENT_NODE
      if (node.localName === cleanTag || node.nodeName === tag || node.nodeName.endsWith(':' + cleanTag)) {
        return node.textContent?.trim() || '';
      }
    }
  }

  return '';
}

/**
 * Decode common HTML entities
 */
function decodeEntities(str: string): string {
  if (!str) return '';
  const parser = new DOMParser();
  const doc = parser.parseFromString(str, 'text/html');
  return doc.body.textContent || str;
}

/** Elements of the old WordPress theme/builder that are removed from imported content. */
const OLD_SITE_CHROME = [
  '.elementor-widget-nav-menu', '.elementor-menu-toggle', 'nav.elementor-nav-menu--dropdown', 'nav.elementor-nav-menu--main',
  '.elementor-widget-social-icons', '.elementor-location-header', '.elementor-location-footer',
  '.elementor-widget-form', '.wpforms-container', '.wpcf7', 'form',
].join(', ');

/** WordPress statuses that are never real content and are left out of imports. */
const EXCLUDED_STATUSES = new Set(['trash', 'auto-draft', 'inherit']);

/** Post meta keys holding the original SEO title / description (All in One SEO, Yoast). */
const SEO_TITLE_KEYS = ['_aioseo_title', '_yoast_wpseo_title'];
const SEO_DESCRIPTION_KEYS = ['_aioseo_description', '_yoast_wpseo_metadesc'];

/** How imported items get their published/draft state. */
export type ImportStatusMode = 'wordpress' | 'draft' | 'published';

/**
 * WordPress dates ("2021-03-04 09:15:00") are the site's local time. Taking the
 * date part directly avoids the day shifting when converted through UTC.
 */
function parseWpDate(raw: string): string {
  const m = raw && raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m && m[1] !== '0000') return `${m[1]}-${m[2]}-${m[3]}`;
  if (raw) {
    const d = new Date(raw);
    if (!isNaN(d.getTime())) return d.toISOString().split('T')[0];
  }
  return new Date().toISOString().split('T')[0];
}

/** Map of author login -> display name from the channel's <wp:author> entries. */
function readAuthorNames(channel: Element | null): Record<string, string> {
  const names: Record<string, string> = {};
  if (!channel) return names;
  Array.from(channel.getElementsByTagName('wp:author')).forEach(a => {
    const login = getXmlNodeValue(a, 'wp:author_login');
    const display = getXmlNodeValue(a, 'wp:author_display_name');
    const first = getXmlNodeValue(a, 'wp:author_first_name');
    const last = getXmlNodeValue(a, 'wp:author_last_name');
    const full = [first, last].filter(Boolean).join(' ');
    if (login) names[login] = decodeEntities(display || full || login);
  });
  return names;
}

/** Status shown in previews and used when "keep WordPress status" is chosen. */
export function isWordPressPublished(status: string): boolean {
  return status === 'publish';
}

function resolvePublished(status: string, mode: ImportStatusMode): boolean {
  if (mode === 'draft') return false;
  if (mode === 'published') return true;
  return isWordPressPublished(status);
}

/**
 * Sanitize and clean HTML content while preserving rich text structure
 */
export function sanitizeArticleContent(html: string): string {
  if (!html) return '';

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');

  // Strip dangerous scripts or styles, but preserve iframe (for youtube), images, tables, lists
  const dangerousTags = ['script', 'style', 'noscript', 'meta', 'link'];
  dangerousTags.forEach(tag => {
    doc.querySelectorAll(tag).forEach(el => el.remove());
  });

  // Old-site page furniture that does not belong in the content: Elementor navigation
  // menus and menu toggles, social-icon bars, header/footer templates and WordPress
  // forms (which cannot submit anywhere on the new site). The new site has its own.
  doc.querySelectorAll(OLD_SITE_CHROME).forEach(el => el.remove());

  // Security: dangerous attributes, URLs and tags are removed by the shared
  // allowlist sanitizer (the old on*/javascript: blocklist missed encoded forms).
  return sanitizeHtml(doc.body.innerHTML).trim();
}

/**
 * Extract content from Elementor JSON if standard content is empty
 */
function recoverElementorContent(elementorJsonStr: string): string {
  if (!elementorJsonStr) return '';
  try {
    const data = JSON.parse(elementorJsonStr);
    if (!Array.isArray(data)) return '';

    let recoveredHtml = '';

    function traverseElements(elements: any[]) {
      if (!Array.isArray(elements)) return;
      for (const el of elements) {
        if (el.widgetType === 'heading' && el.settings?.title) {
          const tag = el.settings.header_size || 'h2';
          recoveredHtml += `<${tag}>${el.settings.title}</${tag}>\n`;
        } else if (el.widgetType === 'text-editor' && el.settings?.editor) {
          recoveredHtml += `${el.settings.editor}\n`;
        } else if (el.widgetType === 'image' && el.settings?.image?.url) {
          recoveredHtml += `<p><img src="${el.settings.image.url}" alt="${el.settings.caption || ''}" /></p>\n`;
        } else if (el.widgetType === 'blockquote' && el.settings?.quote_content) {
          recoveredHtml += `<blockquote><p>${el.settings.quote_content}</p></blockquote>\n`;
        }

        if (el.elements && Array.isArray(el.elements)) {
          traverseElements(el.elements);
        }
      }
    }

    traverseElements(data);
    return recoveredHtml.trim();
  } catch {
    return '';
  }
}

/**
 * Extract the first image found in an HTML snippet
 */
export function extractFirstImageFromHtml(html: string): string | null {
  if (!html) return null;
  const match = html.match(/<img[^>]+src=["']([^"'>]+)["']/i);
  return match ? match[1] : null;
}

/**
 * Validate that a file or string is a WordPress WXR file
 */
export function validateWxrString(xmlString: string): { isValid: boolean; error?: string } {
  if (!xmlString || xmlString.trim().length === 0) {
    return { isValid: false, error: 'The uploaded file is empty.' };
  }

  if (!xmlString.includes('<rss') && !xmlString.includes('<channel')) {
    return { isValid: false, error: 'This file does not appear to be an RSS / XML file.' };
  }

  if (!xmlString.includes('xmlns:wp=') && !xmlString.includes('<wp:wxr_version>')) {
    return { 
      isValid: false, 
      error: 'This file is an XML document, but not a WordPress WXR export. Please export from WordPress Admin → Tools → Export.' 
    };
  }

  return { isValid: true };
}

/**
 * Parse WordPress WXR XML Export file and return all structured blog posts
 */
export function parseWordPressWxr(
  xmlString: string, 
  existingPosts: BlogPost[] = []
): WxrParseResult {
  const validation = validateWxrString(xmlString);
  if (!validation.isValid) {
    throw new Error(validation.error);
  }

  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlString, 'text/xml');

  const parserError = xmlDoc.querySelector('parsererror');
  if (parserError) {
    throw new Error('XML parsing syntax error: ' + (parserError.textContent?.slice(0, 150) || 'Malformed XML'));
  }

  // Channel details
  const channel = xmlDoc.querySelector('channel');
  const siteTitle = channel ? getXmlNodeValue(channel, 'title') : 'WordPress Site';
  const siteUrl = channel ? getXmlNodeValue(channel, 'link') : '';
  const wxrVersion = channel ? getXmlNodeValue(channel, 'wp:wxr_version') : '1.2';
  const authorNames = readAuthorNames(channel);

  // Attachment map (attachment_id -> image_url)
  const attachmentMap: Record<string, string> = {};
  const items = Array.from(xmlDoc.querySelectorAll('item'));

  let pagesCount = 0;
  let attachmentsCount = 0;
  let postsCount = 0;

  // First pass: extract all attachment images
  items.forEach(item => {
    const postType = getXmlNodeValue(item, 'wp:post_type') || getXmlNodeValue(item, 'post_type');
    if (postType === 'attachment') {
      attachmentsCount++;
      const id = getXmlNodeValue(item, 'wp:post_id') || getXmlNodeValue(item, 'post_id');
      const url = getXmlNodeValue(item, 'wp:attachment_url') || getXmlNodeValue(item, 'attachment_url') || getXmlNodeValue(item, 'guid');
      if (id && url) {
        attachmentMap[id] = url;
      }
    } else if (postType === 'page') {
      pagesCount++;
    } else if (postType === 'post') {
      postsCount++;
    }
  });

  // Second pass: extract blog posts
  const posts: ParsedWxrPost[] = [];
  let excludedCount = 0;
  const categoryCounter: Record<string, number> = {};

  items.forEach((item, index) => {
    const postType = getXmlNodeValue(item, 'wp:post_type') || getXmlNodeValue(item, 'post_type');

    // Only process blog posts; trashed and auto-saved items are not content
    if (postType !== 'post') {
      return;
    }
    const itemStatus = getXmlNodeValue(item, 'wp:status') || getXmlNodeValue(item, 'status') || 'publish';
    if (EXCLUDED_STATUSES.has(itemStatus)) {
      excludedCount++;
      return;
    }

    const wp_id = getXmlNodeValue(item, 'wp:post_id') || getXmlNodeValue(item, 'post_id') || `post-${index}`;
    const rawTitle = getXmlNodeValue(item, 'title');
    const title = decodeEntities(rawTitle || 'Untitled Blog Post');

    let slug = getXmlNodeValue(item, 'wp:post_name') || getXmlNodeValue(item, 'post_name');
    if (!slug) {
      slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    }
    if (!slug) {
      slug = `post-${wp_id}`;
    }

    const rawDate = getXmlNodeValue(item, 'wp:post_date') || getXmlNodeValue(item, 'post_date') || getXmlNodeValue(item, 'pubDate');
    const dateStr = parseWpDate(rawDate);

    const status = itemStatus;
    const original_link = getXmlNodeValue(item, 'link') || getXmlNodeValue(item, 'guid');
    const authorLogin = getXmlNodeValue(item, 'dc:creator') || getXmlNodeValue(item, 'creator');
    const author = (authorLogin && (authorNames[authorLogin] || authorLogin)) || 'Sylvester I. Ebhonu';

    // Categories & Tags
    const categories: string[] = [];
    const tags: string[] = [];
    const catNodes = Array.from(item.querySelectorAll('category'));

    catNodes.forEach(cat => {
      const domain = cat.getAttribute('domain');
      const val = decodeEntities(cat.textContent?.trim() || '');
      if (!val) return;

      if (domain === 'category') {
        if (!categories.includes(val)) {
          categories.push(val);
          categoryCounter[val] = (categoryCounter[val] || 0) + 1;
        }
      } else if (domain === 'post_tag') {
        if (!tags.includes(val)) {
          tags.push(val);
        }
      }
    });

    if (categories.length === 0) {
      categories.push('General');
      categoryCounter['General'] = (categoryCounter['General'] || 0) + 1;
    }

    // Postmeta inspection (thumbnails, elementor)
    let thumbnailId: string | null = null;
    let elementorDataStr: string | null = null;
    let seoTitle = '';
    let seoDescription = '';

    const postmetas = Array.from(item.querySelectorAll('wp\\:postmeta, postmeta'));
    postmetas.forEach(meta => {
      const key = getXmlNodeValue(meta, 'wp:meta_key') || getXmlNodeValue(meta, 'meta_key');
      const value = getXmlNodeValue(meta, 'wp:meta_value') || getXmlNodeValue(meta, 'meta_value');

      if (key === '_thumbnail_id') {
        thumbnailId = value;
      } else if (key === '_elementor_data') {
        elementorDataStr = value;
      } else if (SEO_TITLE_KEYS.includes(key) && value && !seoTitle) {
        seoTitle = decodeEntities(value);
      } else if (SEO_DESCRIPTION_KEYS.includes(key) && value && !seoDescription) {
        seoDescription = decodeEntities(value);
      }
    });

    // Content:encoded
    let rawContent = getXmlNodeValue(item, 'content:encoded') || getXmlNodeValue(item, 'encoded') || '';

    // Elementor fallback recovery if content is empty or incomplete
    if ((!rawContent || rawContent.length < 50) && elementorDataStr) {
      const recovered = recoverElementorContent(elementorDataStr);
      if (recovered && recovered.length > rawContent.length) {
        rawContent = recovered;
      }
    }

    const sanitizedContent = sanitizeArticleContent(rawContent);

    // Excerpt:encoded
    let excerpt = decodeEntities(getXmlNodeValue(item, 'excerpt:encoded') || '');
    if (!excerpt && sanitizedContent) {
      const textOnly = sanitizedContent.replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim();
      excerpt = textOnly.length > 200 ? textOnly.slice(0, 200) + '...' : textOnly;
    }

    // Featured Image Resolution
    let featured_image = '';
    let has_featured_image = false;

    if (thumbnailId && attachmentMap[thumbnailId]) {
      featured_image = attachmentMap[thumbnailId];
      has_featured_image = true;
    } else {
      // Fallback: extract first content image
      const firstImg = extractFirstImageFromHtml(sanitizedContent);
      if (firstImg) {
        featured_image = firstImg;
        has_featured_image = true;
      }
      // No image: left empty rather than substituting an unrelated stock photo.
    }

    // Word Count & Reading Time
    const words = sanitizedContent.replace(/<[^>]*>?/gm, ' ').trim().split(/\s+/).filter(Boolean).length;
    const readingTime = `${Math.max(1, Math.ceil(words / 200))} min read`;

    // Duplicate Detection against existing blog posts
    let is_duplicate = false;
    let duplicate_reason: string | undefined;
    let matched_existing_id: string | undefined;

    const matchedPost = existingPosts.find(existing => {
      // Match 1: WordPress Post ID
      if (existing.wp_post_id && String(existing.wp_post_id) === String(wp_id)) {
        duplicate_reason = `Matched WordPress Post ID (#${wp_id})`;
        return true;
      }
      // Match 2: Slug
      if (existing.slug && existing.slug.toLowerCase() === slug.toLowerCase()) {
        duplicate_reason = `Matched URL slug (/${slug})`;
        return true;
      }
      // Match 3: Original Link
      if (original_link && existing.original_link && existing.original_link.toLowerCase() === original_link.toLowerCase()) {
        duplicate_reason = 'Matched original WordPress post URL';
        return true;
      }
      return false;
    });

    if (matchedPost) {
      is_duplicate = true;
      matched_existing_id = matchedPost.id;
    }

    posts.push({
      wp_id,
      title,
      slug,
      content: sanitizedContent,
      excerpt,
      date: dateStr,
      status,
      post_type: postType,
      categories,
      tags,
      author,
      original_link,
      featured_image,
      has_featured_image,
      word_count: words,
      reading_time: readingTime,
      seo_title: seoTitle || undefined,
      seo_description: seoDescription || undefined,
      is_duplicate,
      duplicate_reason,
      matched_existing_id
    });
  });

  // Sort categories by frequency
  const categoriesSummary = Object.entries(categoryCounter)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  return {
    isValidWxr: true,
    siteTitle,
    siteUrl,
    wxrVersion,
    totalItems: items.length,
    postsCount: posts.length,
    pagesCount,
    attachmentsCount,
    posts,
    categoriesSummary,
    excludedCount
  };
}

/**
 * Convert a ParsedWxrPost into the website's BlogPost record
 */
export function convertWxrPostToBlogPost(
  parsed: ParsedWxrPost,
  statusMode: ImportStatusMode = 'wordpress'
): BlogPost {
  const primaryCategory = parsed.categories[0] || 'General';
  // The site stores one category per article; further WordPress categories are kept as tags.
  const tags = [...parsed.tags];
  parsed.categories.slice(1).forEach(c => {
    if (!tags.some(t => t.toLowerCase() === c.toLowerCase())) tags.push(c);
  });
  const isSylvester = /sylvester/i.test(parsed.author || '');
  return {
    id: crypto.randomUUID(),
    title: parsed.title,
    slug: parsed.slug,
    excerpt: parsed.excerpt,
    content: parsed.content,
    featured_image: parsed.featured_image,
    video_url: '',
    category: primaryCategory,
    tags,
    author_name: parsed.author || 'Sylvester I. Ebhonu',
    author_role: isSylvester || !parsed.author ? 'Founder & Lead Consultant' : '',
    author_avatar: isSylvester || !parsed.author ? '/images/sylvester-portrait.png' : '',
    published: resolvePublished(parsed.status, statusMode),
    published_at: parsed.date,
    reading_time: parsed.reading_time,
    seo_title: parsed.seo_title || `${parsed.title} | The Digital Librarian`,
    seo_description: parsed.seo_description || parsed.excerpt,
    wp_post_id: parsed.wp_id,
    original_link: parsed.original_link
  };
}

/**
 * Parse WordPress WXR XML Export file specifically for Pages (wp:post_type = 'page')
 */
export function parseWordPressWxrPages(
  xmlString: string,
  existingPages: Page[] = []
): WxrPageParseResult {
  const validation = validateWxrString(xmlString);
  if (!validation.isValid) {
    throw new Error(validation.error);
  }

  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlString, 'text/xml');

  const parserError = xmlDoc.querySelector('parsererror');
  if (parserError) {
    throw new Error('XML parsing syntax error: ' + (parserError.textContent?.slice(0, 150) || 'Malformed XML'));
  }

  const channel = xmlDoc.querySelector('channel');
  const siteTitle = channel ? getXmlNodeValue(channel, 'title') : 'WordPress Site';
  const siteUrl = channel ? getXmlNodeValue(channel, 'link') : '';
  const wxrVersion = channel ? getXmlNodeValue(channel, 'wp:wxr_version') : '1.2';
  const authorNames = readAuthorNames(channel);

  const attachmentMap: Record<string, string> = {};
  const items = Array.from(xmlDoc.querySelectorAll('item'));

  let pagesCount = 0;
  let attachmentsCount = 0;
  let postsCount = 0;

  // Pass 1: Attachments
  items.forEach(item => {
    const postType = getXmlNodeValue(item, 'wp:post_type') || getXmlNodeValue(item, 'post_type');
    if (postType === 'attachment') {
      attachmentsCount++;
      const id = getXmlNodeValue(item, 'wp:post_id') || getXmlNodeValue(item, 'post_id');
      const url = getXmlNodeValue(item, 'wp:attachment_url') || getXmlNodeValue(item, 'attachment_url') || getXmlNodeValue(item, 'guid');
      if (id && url) attachmentMap[id] = url;
    } else if (postType === 'post') {
      postsCount++;
    } else if (postType === 'page') {
      pagesCount++;
    }
  });

  // Pass 2: Pages
  const pages: ParsedWxrPage[] = [];
  let excludedCount = 0;

  items.forEach((item, index) => {
    const postType = getXmlNodeValue(item, 'wp:post_type') || getXmlNodeValue(item, 'post_type');
    if (postType !== 'page') return;
    const itemStatus = getXmlNodeValue(item, 'wp:status') || getXmlNodeValue(item, 'status') || 'publish';
    if (EXCLUDED_STATUSES.has(itemStatus)) {
      excludedCount++;
      return;
    }

    const wp_id = getXmlNodeValue(item, 'wp:post_id') || getXmlNodeValue(item, 'post_id') || `page-${index}`;
    const rawTitle = getXmlNodeValue(item, 'title');
    const title = decodeEntities(rawTitle || 'Untitled Page');

    let slug = getXmlNodeValue(item, 'wp:post_name') || getXmlNodeValue(item, 'post_name');
    if (!slug) {
      slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    }
    if (!slug) slug = `page-${wp_id}`;

    const rawDate = getXmlNodeValue(item, 'wp:post_date') || getXmlNodeValue(item, 'post_date') || getXmlNodeValue(item, 'pubDate');
    const dateStr = parseWpDate(rawDate);

    const status = itemStatus;
    const original_link = getXmlNodeValue(item, 'link') || getXmlNodeValue(item, 'guid');
    const authorLogin = getXmlNodeValue(item, 'dc:creator') || getXmlNodeValue(item, 'creator');
    const author = (authorLogin && (authorNames[authorLogin] || authorLogin)) || 'Sylvester I. Ebhonu';

    let thumbnailId: string | null = null;
    let elementorDataStr: string | null = null;
    let seoTitle = '';
    let seoDescription = '';

    const postmetas = Array.from(item.querySelectorAll('wp\\:postmeta, postmeta'));
    postmetas.forEach(meta => {
      const key = getXmlNodeValue(meta, 'wp:meta_key') || getXmlNodeValue(meta, 'meta_key');
      const value = getXmlNodeValue(meta, 'wp:meta_value') || getXmlNodeValue(meta, 'meta_value');

      if (key === '_thumbnail_id') thumbnailId = value;
      else if (key === '_elementor_data') elementorDataStr = value;
      else if (SEO_TITLE_KEYS.includes(key) && value && !seoTitle) seoTitle = decodeEntities(value);
      else if (SEO_DESCRIPTION_KEYS.includes(key) && value && !seoDescription) seoDescription = decodeEntities(value);
    });

    let rawContent = getXmlNodeValue(item, 'content:encoded') || getXmlNodeValue(item, 'encoded') || '';

    if ((!rawContent || rawContent.length < 50) && elementorDataStr) {
      const recovered = recoverElementorContent(elementorDataStr);
      if (recovered && recovered.length > rawContent.length) {
        rawContent = recovered;
      }
    }

    const sanitizedContent = sanitizeArticleContent(rawContent);

    let excerpt = decodeEntities(getXmlNodeValue(item, 'excerpt:encoded') || '');
    if (!excerpt && sanitizedContent) {
      const textOnly = sanitizedContent.replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim();
      excerpt = textOnly.length > 200 ? textOnly.slice(0, 200) + '...' : textOnly;
    }

    let featured_image = '';
    let has_featured_image = false;

    if (thumbnailId && attachmentMap[thumbnailId]) {
      featured_image = attachmentMap[thumbnailId];
      has_featured_image = true;
    } else {
      const firstImg = extractFirstImageFromHtml(sanitizedContent);
      if (firstImg) {
        featured_image = firstImg;
        has_featured_image = true;
      }
    }

    const words = sanitizedContent.replace(/<[^>]*>?/gm, ' ').trim().split(/\s+/).filter(Boolean).length;

    // Convert into modular site PageSection[]
    const sections = convertWordPressContentToSections(title, excerpt, sanitizedContent, featured_image);

    // Duplicate detection against existing site custom pages
    let is_duplicate = false;
    let duplicate_reason: string | undefined;
    let matched_existing_id: string | undefined;

    const matchedPage = existingPages.find(existing => {
      if (existing.wp_page_id && String(existing.wp_page_id) === String(wp_id)) {
        duplicate_reason = `Matched WordPress Page ID (#${wp_id})`;
        return true;
      }
      if (existing.slug && existing.slug.toLowerCase() === slug.toLowerCase()) {
        duplicate_reason = `Matched URL slug (/${slug})`;
        return true;
      }
      if (original_link && existing.original_link && existing.original_link.toLowerCase() === original_link.toLowerCase()) {
        duplicate_reason = 'Matched original WordPress page URL';
        return true;
      }
      return false;
    });

    if (matchedPage) {
      is_duplicate = true;
      matched_existing_id = matchedPage.id;
    }

    pages.push({
      wp_id,
      title,
      slug,
      content: sanitizedContent,
      excerpt,
      date: dateStr,
      status,
      post_type: postType,
      author,
      original_link,
      featured_image,
      has_featured_image,
      word_count: words,
      sections,
      seo_title: seoTitle || undefined,
      seo_description: seoDescription || undefined,
      is_duplicate,
      duplicate_reason,
      matched_existing_id
    });
  });

  return {
    isValidWxr: true,
    siteTitle,
    siteUrl,
    wxrVersion,
    totalItems: items.length,
    pagesCount: pages.length,
    postsCount,
    attachmentsCount,
    pages,
    excludedCount
  };
}

/**
 * Convert a ParsedWxrPage into the website's Page record
 */
export function convertWxrPageToSitePage(
  parsed: ParsedWxrPage,
  statusMode: ImportStatusMode = 'draft'
): Page {
  return {
    id: crypto.randomUUID(),
    title: parsed.title,
    slug: parsed.slug,
    sections: parsed.sections,
    featured_image: parsed.featured_image,
    seo_title: parsed.seo_title || `${parsed.title} | The Digital Librarian`,
    seo_description: parsed.seo_description || parsed.excerpt || 'Professional information and guidance from The Digital Librarian.',
    published: resolvePublished(parsed.status, statusMode),
    created_at: parsed.date,
    updated_at: new Date().toISOString(),
    wp_page_id: parsed.wp_id,
    original_link: parsed.original_link
  };
}
