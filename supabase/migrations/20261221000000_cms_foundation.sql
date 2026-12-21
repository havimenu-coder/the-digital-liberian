-- =============================================================================
-- The Digital Librarian - CMS foundation migration (schema only, no content)
-- =============================================================================
-- Creates the 18 CMS tables used by the website, their row-level security (RLS)
-- policies, API grants, the public 'media' storage bucket and its admin-only
-- write policies.
--
-- Safety properties
--   * Transactional: everything runs in one transaction. Any error (including the
--     compatibility checks below) rolls back the whole migration - nothing changes.
--   * Repeatable: safe to run again. Tables/indexes use IF NOT EXISTS; functions are
--     CREATE OR REPLACE; triggers and policies are dropped and recreated by name;
--     grants are reset to exactly the intended set; the bucket is never overwritten.
--   * Non-destructive: no DROP TABLE, TRUNCATE, DELETE or UPDATE of any data row.
--   * Compatibility-checked: if any of the 18 tables already exists, every expected
--     column must exist with the expected type, otherwise the migration aborts.
--
-- Content is NOT included here. Initial content is seeded separately by
-- supabase/seed/20261221000001_initial_content.sql after this migration.
--
-- Requires: Supabase (auth.jwt(), storage schema, anon/authenticated/service_role
-- roles), PostgreSQL 13+ (gen_random_uuid). Run in the Supabase SQL Editor.
-- Generated from supabase/schema.sql table definitions.
-- =============================================================================

BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '120s';

-- -----------------------------------------------------------------------------
-- 0. Preconditions: the Supabase platform pieces this migration depends on
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF current_setting('server_version_num')::int < 130000 THEN
    RAISE EXCEPTION 'PostgreSQL 13 or newer is required (gen_random_uuid). Nothing was changed.';
  END IF;
  IF to_regprocedure('auth.jwt()') IS NULL THEN
    RAISE EXCEPTION 'auth.jwt() not found: this must run in a Supabase project. Nothing was changed.';
  END IF;
  IF to_regclass('storage.buckets') IS NULL OR to_regclass('storage.objects') IS NULL THEN
    RAISE EXCEPTION 'Supabase storage schema not found. Nothing was changed.';
  END IF;
  IF (SELECT count(*) FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')) <> 3 THEN
    RAISE EXCEPTION 'Supabase roles anon/authenticated/service_role not found. Nothing was changed.';
  END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- 1. Compatibility check for tables that ALREADY exist (not just IF NOT EXISTS)
-- -----------------------------------------------------------------------------
CREATE TEMP TABLE _cms_expected_columns (table_name text, column_name text, data_type text) ON COMMIT DROP;
INSERT INTO _cms_expected_columns (table_name, column_name, data_type) VALUES
  ('site_settings', 'id', 'uuid'),
  ('site_settings', 'site_name', 'text'),
  ('site_settings', 'site_tagline', 'text'),
  ('site_settings', 'logo_url', 'text'),
  ('site_settings', 'logo_alt_text', 'text'),
  ('site_settings', 'favicon_url', 'text'),
  ('site_settings', 'primary_color', 'text'),
  ('site_settings', 'accent_color', 'text'),
  ('site_settings', 'dark_color', 'text'),
  ('site_settings', 'contact_phone', 'text'),
  ('site_settings', 'contact_email', 'text'),
  ('site_settings', 'whatsapp_number', 'text'),
  ('site_settings', 'whatsapp_link', 'text'),
  ('site_settings', 'whatsapp_community_link', 'text'),
  ('site_settings', 'social_links', 'jsonb'),
  ('site_settings', 'footer_tagline', 'text'),
  ('site_settings', 'copyright_text', 'text'),
  ('site_settings', 'default_seo_title', 'text'),
  ('site_settings', 'default_seo_description', 'text'),
  ('site_settings', 'default_og_image', 'text'),
  ('site_settings', 'updated_at', 'timestamp with time zone'),
  ('homepage_data', 'id', 'uuid'),
  ('homepage_data', 'hero', 'jsonb'),
  ('homepage_data', 'about_teaser', 'jsonb'),
  ('homepage_data', 'quick_explore', 'jsonb'),
  ('homepage_data', 'featured_learning', 'jsonb'),
  ('homepage_data', 'stats', 'jsonb'),
  ('homepage_data', 'final_cta', 'jsonb'),
  ('homepage_data', 'updated_at', 'timestamp with time zone'),
  ('navigation_items', 'id', 'uuid'),
  ('navigation_items', 'label', 'text'),
  ('navigation_items', 'url', 'text'),
  ('navigation_items', 'display_order', 'integer'),
  ('navigation_items', 'open_in_new_tab', 'boolean'),
  ('navigation_items', 'children', 'jsonb'),
  ('navigation_items', 'created_at', 'timestamp with time zone'),
  ('services', 'id', 'uuid'),
  ('services', 'title', 'text'),
  ('services', 'slug', 'text'),
  ('services', 'short_description', 'text'),
  ('services', 'full_description', 'text'),
  ('services', 'icon', 'text'),
  ('services', 'image_url', 'text'),
  ('services', 'features', 'jsonb'),
  ('services', 'cta_text', 'text'),
  ('services', 'cta_url', 'text'),
  ('services', 'display_order', 'integer'),
  ('services', 'published', 'boolean'),
  ('services', 'created_at', 'timestamp with time zone'),
  ('resources', 'id', 'uuid'),
  ('resources', 'title', 'text'),
  ('resources', 'slug', 'text'),
  ('resources', 'category', 'text'),
  ('resources', 'description', 'text'),
  ('resources', 'content', 'text'),
  ('resources', 'thumbnail_url', 'text'),
  ('resources', 'external_url', 'text'),
  ('resources', 'download_url', 'text'),
  ('resources', 'price', 'text'),
  ('resources', 'author', 'text'),
  ('resources', 'featured', 'boolean'),
  ('resources', 'published', 'boolean'),
  ('resources', 'created_at', 'timestamp with time zone'),
  ('ai_tools', 'id', 'uuid'),
  ('ai_tools', 'name', 'text'),
  ('ai_tools', 'category', 'text'),
  ('ai_tools', 'category_label', 'text'),
  ('ai_tools', 'description', 'text'),
  ('ai_tools', 'website_url', 'text'),
  ('ai_tools', 'is_free', 'boolean'),
  ('ai_tools', 'requires_premium', 'boolean'),
  ('ai_tools', 'tags', 'jsonb'),
  ('ai_tools', 'created_at', 'timestamp with time zone'),
  ('blog_posts', 'id', 'uuid'),
  ('blog_posts', 'title', 'text'),
  ('blog_posts', 'slug', 'text'),
  ('blog_posts', 'excerpt', 'text'),
  ('blog_posts', 'content', 'text'),
  ('blog_posts', 'featured_image', 'text'),
  ('blog_posts', 'category', 'text'),
  ('blog_posts', 'video_url', 'text'),
  ('blog_posts', 'tags', 'jsonb'),
  ('blog_posts', 'author_name', 'text'),
  ('blog_posts', 'author_role', 'text'),
  ('blog_posts', 'author_avatar', 'text'),
  ('blog_posts', 'published', 'boolean'),
  ('blog_posts', 'published_at', 'timestamp with time zone'),
  ('blog_posts', 'reading_time', 'text'),
  ('blog_posts', 'seo_title', 'text'),
  ('blog_posts', 'seo_description', 'text'),
  ('blog_posts', 'wp_post_id', 'text'),
  ('blog_posts', 'original_link', 'text'),
  ('events', 'id', 'uuid'),
  ('events', 'title', 'text'),
  ('events', 'slug', 'text'),
  ('events', 'tagline', 'text'),
  ('events', 'category', 'text'),
  ('events', 'status', 'text'),
  ('events', 'date', 'date'),
  ('events', 'time', 'text'),
  ('events', 'location', 'text'),
  ('events', 'is_virtual', 'boolean'),
  ('events', 'flyer_url', 'text'),
  ('events', 'video_url', 'text'),
  ('events', 'description', 'text'),
  ('events', 'expectations', 'jsonb'),
  ('events', 'investment_tiers', 'jsonb'),
  ('events', 'bank_details', 'jsonb'),
  ('events', 'whatsapp_redirect_url', 'text'),
  ('events', 'published', 'boolean'),
  ('events', 'featured', 'boolean'),
  ('events', 'created_at', 'timestamp with time zone'),
  ('event_galleries', 'id', 'uuid'),
  ('event_galleries', 'title', 'text'),
  ('event_galleries', 'description', 'text'),
  ('event_galleries', 'event_date', 'date'),
  ('event_galleries', 'published', 'boolean'),
  ('event_galleries', 'created_at', 'timestamp with time zone'),
  ('event_galleries', 'updated_at', 'timestamp with time zone'),
  ('event_gallery_photos', 'id', 'uuid'),
  ('event_gallery_photos', 'gallery_id', 'uuid'),
  ('event_gallery_photos', 'image_url', 'text'),
  ('event_gallery_photos', 'caption', 'text'),
  ('event_gallery_photos', 'display_order', 'integer'),
  ('event_gallery_photos', 'created_at', 'timestamp with time zone'),
  ('initiatives', 'id', 'uuid'),
  ('initiatives', 'title', 'text'),
  ('initiatives', 'slug', 'text'),
  ('initiatives', 'tagline', 'text'),
  ('initiatives', 'short_description', 'text'),
  ('initiatives', 'content', 'text'),
  ('initiatives', 'featured_image', 'text'),
  ('initiatives', 'logo_url', 'text'),
  ('initiatives', 'published', 'boolean'),
  ('initiatives', 'display_order', 'integer'),
  ('initiatives', 'created_at', 'timestamp with time zone'),
  ('honorees', 'id', 'uuid'),
  ('honorees', 'name', 'text'),
  ('honorees', 'month', 'text'),
  ('honorees', 'year', 'integer'),
  ('honorees', 'country', 'text'),
  ('honorees', 'institution', 'text'),
  ('honorees', 'role', 'text'),
  ('honorees', 'bio', 'text'),
  ('honorees', 'photo_url', 'text'),
  ('honorees', 'featured_quote', 'text'),
  ('honorees', 'interview_url', 'text'),
  ('honorees', 'created_at', 'timestamp with time zone'),
  ('team_members', 'id', 'uuid'),
  ('team_members', 'name', 'text'),
  ('team_members', 'role', 'text'),
  ('team_members', 'organization', 'text'),
  ('team_members', 'bio', 'text'),
  ('team_members', 'photo_url', 'text'),
  ('team_members', 'display_order', 'integer'),
  ('team_members', 'initiative', 'text'),
  ('team_members', 'is_active', 'boolean'),
  ('team_members', 'social_links', 'jsonb'),
  ('team_members', 'created_at', 'timestamp with time zone'),
  ('testimonials', 'id', 'uuid'),
  ('testimonials', 'name', 'text'),
  ('testimonials', 'role', 'text'),
  ('testimonials', 'organization', 'text'),
  ('testimonials', 'quote', 'text'),
  ('testimonials', 'photo_url', 'text'),
  ('testimonials', 'rating', 'integer'),
  ('testimonials', 'featured', 'boolean'),
  ('testimonials', 'location_context', 'text'),
  ('testimonials', 'created_at', 'timestamp with time zone'),
  ('partners', 'id', 'uuid'),
  ('partners', 'name', 'text'),
  ('partners', 'logo_url', 'text'),
  ('partners', 'website_url', 'text'),
  ('partners', 'description', 'text'),
  ('partners', 'display_order', 'integer'),
  ('partners', 'created_at', 'timestamp with time zone'),
  ('pages', 'id', 'uuid'),
  ('pages', 'title', 'text'),
  ('pages', 'slug', 'text'),
  ('pages', 'sections', 'jsonb'),
  ('pages', 'featured_image', 'text'),
  ('pages', 'seo_title', 'text'),
  ('pages', 'seo_description', 'text'),
  ('pages', 'published', 'boolean'),
  ('pages', 'created_at', 'timestamp with time zone'),
  ('pages', 'updated_at', 'timestamp with time zone'),
  ('pages', 'wp_page_id', 'text'),
  ('pages', 'original_link', 'text'),
  ('form_submissions', 'id', 'uuid'),
  ('form_submissions', 'form_type', 'text'),
  ('form_submissions', 'data', 'jsonb'),
  ('form_submissions', 'status', 'text'),
  ('form_submissions', 'created_at', 'timestamp with time zone'),
  ('media_items', 'id', 'uuid'),
  ('media_items', 'title', 'text'),
  ('media_items', 'file_name', 'text'),
  ('media_items', 'file_url', 'text'),
  ('media_items', 'file_type', 'text'),
  ('media_items', 'file_size', 'text'),
  ('media_items', 'created_at', 'timestamp with time zone');

DO $$
DECLARE
  problems text;
BEGIN
  -- Same-named objects that are not ordinary tables (views etc.) cannot be reused.
  SELECT string_agg(format('public.%s is a %s, not a table', c.relname,
           CASE c.relkind WHEN 'v' THEN 'view' WHEN 'm' THEN 'materialized view' WHEN 'f' THEN 'foreign table' WHEN 'p' THEN 'partitioned table' ELSE c.relkind::text END), '; ')
    INTO problems
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relkind <> 'r'
     AND c.relname IN (SELECT DISTINCT table_name FROM _cms_expected_columns);
  IF problems IS NOT NULL THEN
    RAISE EXCEPTION 'Incompatible existing objects - nothing was changed: %', problems;
  END IF;

  -- Every expected column of an existing table must exist with the expected type.
  SELECT string_agg(format('%s.%s (expected %s, found %s)', e.table_name, e.column_name, e.data_type, coalesce(c.data_type, 'missing')), '; ')
    INTO problems
    FROM _cms_expected_columns e
    JOIN information_schema.tables t ON t.table_schema = 'public' AND t.table_name = e.table_name AND t.table_type = 'BASE TABLE'
    LEFT JOIN information_schema.columns c ON c.table_schema = 'public' AND c.table_name = e.table_name AND c.column_name = e.column_name
   WHERE c.data_type IS DISTINCT FROM e.data_type;
  IF problems IS NOT NULL THEN
    RAISE EXCEPTION 'Existing tables are incompatible with the website - nothing was changed: %', problems;
  END IF;

  -- New unique indexes below must not conflict with existing data.
  IF to_regclass('public.blog_posts') IS NOT NULL THEN
    EXECUTE 'SELECT string_agg(wp_post_id, '', '') FROM (SELECT wp_post_id FROM public.blog_posts WHERE wp_post_id IS NOT NULL GROUP BY 1 HAVING count(*) > 1) d' INTO problems;
    IF problems IS NOT NULL THEN
      RAISE EXCEPTION 'Duplicate blog_posts.wp_post_id values (%) - resolve them first. Nothing was changed.', problems;
    END IF;
  END IF;
  IF to_regclass('public.pages') IS NOT NULL THEN
    EXECUTE 'SELECT string_agg(wp_page_id, '', '') FROM (SELECT wp_page_id FROM public.pages WHERE wp_page_id IS NOT NULL GROUP BY 1 HAVING count(*) > 1) d' INTO problems;
    IF problems IS NOT NULL THEN
      RAISE EXCEPTION 'Duplicate pages.wp_page_id values (%) - resolve them first. Nothing was changed.', problems;
    END IF;
  END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- 2. Tables (identical columns to supabase/schema.sql; ids use gen_random_uuid())
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.site_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_name TEXT NOT NULL DEFAULT 'The Digital Librarian',
  site_tagline TEXT NOT NULL,
  logo_url TEXT,
  logo_alt_text TEXT,
  favicon_url TEXT,
  primary_color TEXT DEFAULT '#FFFFFF',
  accent_color TEXT DEFAULT '#009DF6',
  dark_color TEXT DEFAULT '#00003F',
  contact_phone TEXT,
  contact_email TEXT,
  whatsapp_number TEXT,
  whatsapp_link TEXT,
  whatsapp_community_link TEXT,
  social_links JSONB DEFAULT '{}'::jsonb,
  footer_tagline TEXT,
  copyright_text TEXT,
  default_seo_title TEXT,
  default_seo_description TEXT,
  default_og_image TEXT,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.homepage_data (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hero JSONB NOT NULL DEFAULT '{}'::jsonb,
  about_teaser JSONB NOT NULL DEFAULT '{}'::jsonb,
  quick_explore JSONB NOT NULL DEFAULT '{}'::jsonb,
  featured_learning JSONB NOT NULL DEFAULT '{}'::jsonb,
  stats JSONB NOT NULL DEFAULT '{}'::jsonb,
  final_cta JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.navigation_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  label TEXT NOT NULL,
  url TEXT NOT NULL,
  display_order INTEGER NOT NULL DEFAULT 1,
  open_in_new_tab BOOLEAN DEFAULT false,
  children JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  short_description TEXT NOT NULL,
  full_description TEXT NOT NULL,
  icon TEXT NOT NULL,
  image_url TEXT,
  features JSONB DEFAULT '[]'::jsonb,
  cta_text TEXT DEFAULT 'Explore Solution →',
  cta_url TEXT,
  display_order INTEGER NOT NULL DEFAULT 1,
  published BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  content TEXT,
  thumbnail_url TEXT,
  external_url TEXT,
  download_url TEXT,
  price TEXT,
  author TEXT NOT NULL,
  featured BOOLEAN DEFAULT false,
  published BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.ai_tools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  category_label TEXT NOT NULL,
  description TEXT NOT NULL,
  website_url TEXT NOT NULL,
  is_free BOOLEAN DEFAULT true,
  requires_premium BOOLEAN DEFAULT false,
  tags JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.blog_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  excerpt TEXT NOT NULL,
  content TEXT NOT NULL,
  featured_image TEXT,
  category TEXT NOT NULL,
  video_url TEXT,
  tags JSONB DEFAULT '[]'::jsonb,
  author_name TEXT NOT NULL,
  author_role TEXT,
  author_avatar TEXT,
  published BOOLEAN DEFAULT true,
  published_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
  reading_time TEXT DEFAULT '5 min read',
  seo_title TEXT,
  seo_description TEXT,
  wp_post_id TEXT,
  original_link TEXT
);

CREATE TABLE IF NOT EXISTS public.events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  tagline TEXT,
  category TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'upcoming',
  date DATE NOT NULL,
  time TEXT NOT NULL,
  location TEXT NOT NULL,
  is_virtual BOOLEAN DEFAULT true,
  flyer_url TEXT,
  video_url TEXT,
  description TEXT NOT NULL,
  expectations JSONB DEFAULT '[]'::jsonb,
  investment_tiers JSONB DEFAULT '[]'::jsonb,
  bank_details JSONB DEFAULT '{}'::jsonb,
  whatsapp_redirect_url TEXT,
  published BOOLEAN DEFAULT true,
  featured BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.event_galleries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  event_date DATE NOT NULL,
  published BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.event_gallery_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gallery_id UUID NOT NULL REFERENCES public.event_galleries(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  display_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.initiatives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  tagline TEXT,
  short_description TEXT NOT NULL,
  content TEXT NOT NULL,
  featured_image TEXT,
  logo_url TEXT,
  published BOOLEAN DEFAULT true,
  display_order INTEGER DEFAULT 1,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.honorees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  month TEXT NOT NULL,
  year INTEGER NOT NULL,
  country TEXT NOT NULL,
  institution TEXT NOT NULL,
  role TEXT NOT NULL,
  bio TEXT NOT NULL,
  photo_url TEXT,
  featured_quote TEXT,
  interview_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.team_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  organization TEXT,
  bio TEXT NOT NULL,
  photo_url TEXT,
  display_order INTEGER DEFAULT 1,
  initiative TEXT DEFAULT 'core',
  is_active BOOLEAN DEFAULT true,
  social_links JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.testimonials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  organization TEXT NOT NULL,
  quote TEXT NOT NULL,
  photo_url TEXT,
  rating INTEGER DEFAULT 5,
  featured BOOLEAN DEFAULT true,
  location_context TEXT DEFAULT 'home',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.partners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  logo_url TEXT NOT NULL,
  website_url TEXT,
  description TEXT,
  display_order INTEGER DEFAULT 1,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  sections JSONB NOT NULL DEFAULT '[]'::jsonb,
  featured_image TEXT,
  seo_title TEXT,
  seo_description TEXT,
  published BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
  wp_page_id TEXT,
  original_link TEXT
);

CREATE TABLE IF NOT EXISTS public.form_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  form_type TEXT NOT NULL,
  data JSONB NOT NULL,
  status TEXT DEFAULT 'new',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.media_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  file_type TEXT NOT NULL,
  file_size TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- -----------------------------------------------------------------------------
-- 3. Indexes (public listings, foreign key, duplicate-import protection)
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS blog_posts_published_idx ON public.blog_posts (published, published_at DESC);
CREATE INDEX IF NOT EXISTS events_published_date_idx ON public.events (published, date);
CREATE INDEX IF NOT EXISTS pages_published_idx ON public.pages (published);
CREATE INDEX IF NOT EXISTS event_galleries_published_idx ON public.event_galleries (published, event_date DESC);
CREATE INDEX IF NOT EXISTS event_gallery_photos_gallery_idx ON public.event_gallery_photos (gallery_id, display_order);
CREATE INDEX IF NOT EXISTS navigation_items_order_idx ON public.navigation_items (display_order);
CREATE INDEX IF NOT EXISTS form_submissions_created_idx ON public.form_submissions (created_at DESC);
-- One row per imported WordPress post/page (prevents duplicate XML imports).
CREATE UNIQUE INDEX IF NOT EXISTS blog_posts_wp_post_id_key ON public.blog_posts (wp_post_id) WHERE wp_post_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS pages_wp_page_id_key ON public.pages (wp_page_id) WHERE wp_page_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 4. Private helper schema (not exposed through the Data API)
-- -----------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS cms_private;
REVOKE ALL ON SCHEMA cms_private FROM PUBLIC;
GRANT USAGE ON SCHEMA cms_private TO anon, authenticated, service_role;

-- Admin check used by every write policy. Admin status comes ONLY from the
-- server-managed app_metadata.role claim (never user_metadata).
CREATE OR REPLACE FUNCTION cms_private.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = ''
AS $fn$
  SELECT coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false)
$fn$;
REVOKE ALL ON FUNCTION cms_private.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION cms_private.is_admin() TO anon, authenticated, service_role;

-- Keeps updated_at current on every UPDATE.
CREATE OR REPLACE FUNCTION cms_private.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $fn$
BEGIN
  NEW.updated_at := timezone('utc', now());
  RETURN NEW;
END
$fn$;

DROP TRIGGER IF EXISTS set_updated_at ON public.site_settings;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.site_settings FOR EACH ROW EXECUTE FUNCTION cms_private.set_updated_at();
DROP TRIGGER IF EXISTS set_updated_at ON public.homepage_data;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.homepage_data FOR EACH ROW EXECUTE FUNCTION cms_private.set_updated_at();
DROP TRIGGER IF EXISTS set_updated_at ON public.event_galleries;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.event_galleries FOR EACH ROW EXECUTE FUNCTION cms_private.set_updated_at();
DROP TRIGGER IF EXISTS set_updated_at ON public.pages;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.pages FOR EACH ROW EXECUTE FUNCTION cms_private.set_updated_at();

-- Migration bookkeeping (private).
CREATE TABLE IF NOT EXISTS cms_private.applied_migrations (
  id text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);
REVOKE ALL ON cms_private.applied_migrations FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 5. Row-level security
-- -----------------------------------------------------------------------------
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.homepage_data ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.navigation_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_tools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blog_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_galleries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_gallery_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.initiatives ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.honorees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.testimonials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_items ENABLE ROW LEVEL SECURITY;

-- Remove policies from earlier scripts (schema.sql / 20261112 migration) and from
-- previous runs of this migration, so the final set is exactly the one below.
DROP POLICY IF EXISTS "Admin all site_settings" ON public.site_settings;
DROP POLICY IF EXISTS "Public read site_settings" ON public.site_settings;
DROP POLICY IF EXISTS "cms_public_read" ON public.site_settings;
DROP POLICY IF EXISTS "cms_admin_all" ON public.site_settings;
DROP POLICY IF EXISTS "cms_public_insert" ON public.site_settings;
DROP POLICY IF EXISTS "Admin all homepage_data" ON public.homepage_data;
DROP POLICY IF EXISTS "Public read homepage_data" ON public.homepage_data;
DROP POLICY IF EXISTS "cms_public_read" ON public.homepage_data;
DROP POLICY IF EXISTS "cms_admin_all" ON public.homepage_data;
DROP POLICY IF EXISTS "cms_public_insert" ON public.homepage_data;
DROP POLICY IF EXISTS "Admin all navigation_items" ON public.navigation_items;
DROP POLICY IF EXISTS "Public read navigation_items" ON public.navigation_items;
DROP POLICY IF EXISTS "cms_public_read" ON public.navigation_items;
DROP POLICY IF EXISTS "cms_admin_all" ON public.navigation_items;
DROP POLICY IF EXISTS "cms_public_insert" ON public.navigation_items;
DROP POLICY IF EXISTS "Admin all services" ON public.services;
DROP POLICY IF EXISTS "Public read services" ON public.services;
DROP POLICY IF EXISTS "cms_public_read" ON public.services;
DROP POLICY IF EXISTS "cms_admin_all" ON public.services;
DROP POLICY IF EXISTS "cms_public_insert" ON public.services;
DROP POLICY IF EXISTS "Admin all resources" ON public.resources;
DROP POLICY IF EXISTS "Public read resources" ON public.resources;
DROP POLICY IF EXISTS "cms_public_read" ON public.resources;
DROP POLICY IF EXISTS "cms_admin_all" ON public.resources;
DROP POLICY IF EXISTS "cms_public_insert" ON public.resources;
DROP POLICY IF EXISTS "Admin all ai_tools" ON public.ai_tools;
DROP POLICY IF EXISTS "Public read ai_tools" ON public.ai_tools;
DROP POLICY IF EXISTS "cms_public_read" ON public.ai_tools;
DROP POLICY IF EXISTS "cms_admin_all" ON public.ai_tools;
DROP POLICY IF EXISTS "cms_public_insert" ON public.ai_tools;
DROP POLICY IF EXISTS "Admin all blog_posts" ON public.blog_posts;
DROP POLICY IF EXISTS "Public read blog_posts" ON public.blog_posts;
DROP POLICY IF EXISTS "cms_public_read" ON public.blog_posts;
DROP POLICY IF EXISTS "cms_admin_all" ON public.blog_posts;
DROP POLICY IF EXISTS "cms_public_insert" ON public.blog_posts;
DROP POLICY IF EXISTS "Admin all events" ON public.events;
DROP POLICY IF EXISTS "Public read events" ON public.events;
DROP POLICY IF EXISTS "cms_public_read" ON public.events;
DROP POLICY IF EXISTS "cms_admin_all" ON public.events;
DROP POLICY IF EXISTS "cms_public_insert" ON public.events;
DROP POLICY IF EXISTS "Admin all event_galleries" ON public.event_galleries;
DROP POLICY IF EXISTS "Public read event_galleries" ON public.event_galleries;
DROP POLICY IF EXISTS "Public read published event galleries" ON public.event_galleries;
DROP POLICY IF EXISTS "cms_public_read" ON public.event_galleries;
DROP POLICY IF EXISTS "cms_admin_all" ON public.event_galleries;
DROP POLICY IF EXISTS "cms_public_insert" ON public.event_galleries;
DROP POLICY IF EXISTS "Admin all event_gallery_photos" ON public.event_gallery_photos;
DROP POLICY IF EXISTS "Public read event_gallery_photos" ON public.event_gallery_photos;
DROP POLICY IF EXISTS "Public read photos in published galleries" ON public.event_gallery_photos;
DROP POLICY IF EXISTS "cms_public_read" ON public.event_gallery_photos;
DROP POLICY IF EXISTS "cms_admin_all" ON public.event_gallery_photos;
DROP POLICY IF EXISTS "cms_public_insert" ON public.event_gallery_photos;
DROP POLICY IF EXISTS "Admin all initiatives" ON public.initiatives;
DROP POLICY IF EXISTS "Public read initiatives" ON public.initiatives;
DROP POLICY IF EXISTS "cms_public_read" ON public.initiatives;
DROP POLICY IF EXISTS "cms_admin_all" ON public.initiatives;
DROP POLICY IF EXISTS "cms_public_insert" ON public.initiatives;
DROP POLICY IF EXISTS "Admin all honorees" ON public.honorees;
DROP POLICY IF EXISTS "Public read honorees" ON public.honorees;
DROP POLICY IF EXISTS "cms_public_read" ON public.honorees;
DROP POLICY IF EXISTS "cms_admin_all" ON public.honorees;
DROP POLICY IF EXISTS "cms_public_insert" ON public.honorees;
DROP POLICY IF EXISTS "Admin all team_members" ON public.team_members;
DROP POLICY IF EXISTS "Public read team_members" ON public.team_members;
DROP POLICY IF EXISTS "cms_public_read" ON public.team_members;
DROP POLICY IF EXISTS "cms_admin_all" ON public.team_members;
DROP POLICY IF EXISTS "cms_public_insert" ON public.team_members;
DROP POLICY IF EXISTS "Admin all testimonials" ON public.testimonials;
DROP POLICY IF EXISTS "Public read testimonials" ON public.testimonials;
DROP POLICY IF EXISTS "cms_public_read" ON public.testimonials;
DROP POLICY IF EXISTS "cms_admin_all" ON public.testimonials;
DROP POLICY IF EXISTS "cms_public_insert" ON public.testimonials;
DROP POLICY IF EXISTS "Admin all partners" ON public.partners;
DROP POLICY IF EXISTS "Public read partners" ON public.partners;
DROP POLICY IF EXISTS "cms_public_read" ON public.partners;
DROP POLICY IF EXISTS "cms_admin_all" ON public.partners;
DROP POLICY IF EXISTS "cms_public_insert" ON public.partners;
DROP POLICY IF EXISTS "Admin all pages" ON public.pages;
DROP POLICY IF EXISTS "Public read pages" ON public.pages;
DROP POLICY IF EXISTS "Public read published pages" ON public.pages;
DROP POLICY IF EXISTS "cms_public_read" ON public.pages;
DROP POLICY IF EXISTS "cms_admin_all" ON public.pages;
DROP POLICY IF EXISTS "cms_public_insert" ON public.pages;
DROP POLICY IF EXISTS "Admin all form_submissions" ON public.form_submissions;
DROP POLICY IF EXISTS "Public read form_submissions" ON public.form_submissions;
DROP POLICY IF EXISTS "Public insert submissions" ON public.form_submissions;
DROP POLICY IF EXISTS "cms_public_read" ON public.form_submissions;
DROP POLICY IF EXISTS "cms_admin_all" ON public.form_submissions;
DROP POLICY IF EXISTS "cms_public_insert" ON public.form_submissions;
DROP POLICY IF EXISTS "Admin all media_items" ON public.media_items;
DROP POLICY IF EXISTS "Public read media_items" ON public.media_items;
DROP POLICY IF EXISTS "Public read media" ON public.media_items;
DROP POLICY IF EXISTS "cms_public_read" ON public.media_items;
DROP POLICY IF EXISTS "cms_admin_all" ON public.media_items;
DROP POLICY IF EXISTS "cms_public_insert" ON public.media_items;

-- Public (anon + signed-in) read access: published content only.
CREATE POLICY cms_public_read ON public.site_settings FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY cms_public_read ON public.homepage_data FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY cms_public_read ON public.navigation_items FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY cms_public_read ON public.ai_tools FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY cms_public_read ON public.honorees FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY cms_public_read ON public.testimonials FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY cms_public_read ON public.partners FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY cms_public_read ON public.services FOR SELECT TO anon, authenticated USING (published = true);
CREATE POLICY cms_public_read ON public.resources FOR SELECT TO anon, authenticated USING (published = true);
CREATE POLICY cms_public_read ON public.blog_posts FOR SELECT TO anon, authenticated USING (published = true);
CREATE POLICY cms_public_read ON public.events FOR SELECT TO anon, authenticated USING (published = true);
CREATE POLICY cms_public_read ON public.initiatives FOR SELECT TO anon, authenticated USING (published = true);
CREATE POLICY cms_public_read ON public.pages FOR SELECT TO anon, authenticated USING (published = true);
CREATE POLICY cms_public_read ON public.event_galleries FOR SELECT TO anon, authenticated USING (published = true);
CREATE POLICY cms_public_read ON public.team_members FOR SELECT TO anon, authenticated USING (is_active = true);
CREATE POLICY cms_public_read ON public.event_gallery_photos FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.event_galleries g WHERE g.id = gallery_id AND g.published = true));

-- Public form submissions: insert only (never read), limited to the site's
-- form types, always status 'new', payload capped at 32 KB.
CREATE POLICY cms_public_insert ON public.form_submissions FOR INSERT TO anon, authenticated
  WITH CHECK (
    status = 'new'
    AND form_type IN ('contact', 'gift_download', 'event_registration', 'lsa_nomination', 'lsa_impact')
    AND jsonb_typeof(data) = 'object'
    AND pg_column_size(data) <= 32768
  );

-- Administrators: full access to every CMS table.
CREATE POLICY cms_admin_all ON public.site_settings FOR ALL TO authenticated USING (cms_private.is_admin()) WITH CHECK (cms_private.is_admin());
CREATE POLICY cms_admin_all ON public.homepage_data FOR ALL TO authenticated USING (cms_private.is_admin()) WITH CHECK (cms_private.is_admin());
CREATE POLICY cms_admin_all ON public.navigation_items FOR ALL TO authenticated USING (cms_private.is_admin()) WITH CHECK (cms_private.is_admin());
CREATE POLICY cms_admin_all ON public.services FOR ALL TO authenticated USING (cms_private.is_admin()) WITH CHECK (cms_private.is_admin());
CREATE POLICY cms_admin_all ON public.resources FOR ALL TO authenticated USING (cms_private.is_admin()) WITH CHECK (cms_private.is_admin());
CREATE POLICY cms_admin_all ON public.ai_tools FOR ALL TO authenticated USING (cms_private.is_admin()) WITH CHECK (cms_private.is_admin());
CREATE POLICY cms_admin_all ON public.blog_posts FOR ALL TO authenticated USING (cms_private.is_admin()) WITH CHECK (cms_private.is_admin());
CREATE POLICY cms_admin_all ON public.events FOR ALL TO authenticated USING (cms_private.is_admin()) WITH CHECK (cms_private.is_admin());
CREATE POLICY cms_admin_all ON public.event_galleries FOR ALL TO authenticated USING (cms_private.is_admin()) WITH CHECK (cms_private.is_admin());
CREATE POLICY cms_admin_all ON public.event_gallery_photos FOR ALL TO authenticated USING (cms_private.is_admin()) WITH CHECK (cms_private.is_admin());
CREATE POLICY cms_admin_all ON public.initiatives FOR ALL TO authenticated USING (cms_private.is_admin()) WITH CHECK (cms_private.is_admin());
CREATE POLICY cms_admin_all ON public.honorees FOR ALL TO authenticated USING (cms_private.is_admin()) WITH CHECK (cms_private.is_admin());
CREATE POLICY cms_admin_all ON public.team_members FOR ALL TO authenticated USING (cms_private.is_admin()) WITH CHECK (cms_private.is_admin());
CREATE POLICY cms_admin_all ON public.testimonials FOR ALL TO authenticated USING (cms_private.is_admin()) WITH CHECK (cms_private.is_admin());
CREATE POLICY cms_admin_all ON public.partners FOR ALL TO authenticated USING (cms_private.is_admin()) WITH CHECK (cms_private.is_admin());
CREATE POLICY cms_admin_all ON public.pages FOR ALL TO authenticated USING (cms_private.is_admin()) WITH CHECK (cms_private.is_admin());
CREATE POLICY cms_admin_all ON public.form_submissions FOR ALL TO authenticated USING (cms_private.is_admin()) WITH CHECK (cms_private.is_admin());
CREATE POLICY cms_admin_all ON public.media_items FOR ALL TO authenticated USING (cms_private.is_admin()) WITH CHECK (cms_private.is_admin());

-- -----------------------------------------------------------------------------
-- 6. Data API grants: reset to exactly the intended privileges (RLS still applies)
-- -----------------------------------------------------------------------------
REVOKE ALL ON TABLE public.site_settings, public.homepage_data, public.navigation_items, public.services, public.resources, public.ai_tools, public.blog_posts, public.events, public.event_galleries, public.event_gallery_photos, public.initiatives, public.honorees, public.team_members, public.testimonials, public.partners, public.pages, public.form_submissions, public.media_items FROM anon, authenticated;
GRANT SELECT ON TABLE public.site_settings, public.homepage_data, public.navigation_items, public.services, public.resources, public.ai_tools, public.blog_posts, public.events, public.event_galleries, public.event_gallery_photos, public.initiatives, public.honorees, public.team_members, public.testimonials, public.partners, public.pages TO anon;
GRANT INSERT ON TABLE public.form_submissions TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.site_settings, public.homepage_data, public.navigation_items, public.services, public.resources, public.ai_tools, public.blog_posts, public.events, public.event_galleries, public.event_gallery_photos, public.initiatives, public.honorees, public.team_members, public.testimonials, public.partners, public.pages, public.form_submissions, public.media_items TO authenticated;
GRANT ALL ON TABLE public.site_settings, public.homepage_data, public.navigation_items, public.services, public.resources, public.ai_tools, public.blog_posts, public.events, public.event_galleries, public.event_gallery_photos, public.initiatives, public.honorees, public.team_members, public.testimonials, public.partners, public.pages, public.form_submissions, public.media_items TO service_role;

-- -----------------------------------------------------------------------------
-- 7. Storage: public 'media' bucket (images and PDFs), admin-only writes
-- -----------------------------------------------------------------------------
-- Created only if missing; an existing bucket is never changed (checked below).
-- SVG is deliberately excluded (it can carry script).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('media', 'media', true, 52428800,
        ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'application/pdf', 'video/mp4'])
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT (SELECT public FROM storage.buckets WHERE id = 'media') THEN
    RAISE NOTICE 'Existing bucket "media" is PRIVATE; it was left unchanged. Published image/PDF URLs need it to be public - review manually.';
  END IF;
END
$$;

DROP POLICY IF EXISTS "Admin upload media files" ON storage.objects;
DROP POLICY IF EXISTS "Admin update media files" ON storage.objects;
DROP POLICY IF EXISTS "Admin delete media files" ON storage.objects;
DROP POLICY IF EXISTS cms_media_admin_select ON storage.objects;
DROP POLICY IF EXISTS cms_media_admin_insert ON storage.objects;
DROP POLICY IF EXISTS cms_media_admin_update ON storage.objects;
DROP POLICY IF EXISTS cms_media_admin_delete ON storage.objects;
-- Public downloads use the bucket's public URLs, which need no read policy.
CREATE POLICY cms_media_admin_select ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'media' AND cms_private.is_admin());
CREATE POLICY cms_media_admin_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'media' AND cms_private.is_admin());
CREATE POLICY cms_media_admin_update ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'media' AND cms_private.is_admin()) WITH CHECK (bucket_id = 'media' AND cms_private.is_admin());
CREATE POLICY cms_media_admin_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'media' AND cms_private.is_admin());

-- -----------------------------------------------------------------------------
-- 8. Self-check: abort (roll back everything) if the result is not as intended
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  expected text[] := ARRAY['site_settings', 'homepage_data', 'navigation_items', 'services', 'resources', 'ai_tools', 'blog_posts', 'events', 'event_galleries', 'event_gallery_photos', 'initiatives', 'honorees', 'team_members', 'testimonials', 'partners', 'pages', 'form_submissions', 'media_items'];
  missing text;
BEGIN
  SELECT string_agg(t, ', ') INTO missing FROM unnest(expected) t WHERE to_regclass('public.' || t) IS NULL;
  IF missing IS NOT NULL THEN RAISE EXCEPTION 'Self-check failed, tables missing: %', missing; END IF;

  SELECT string_agg(c.relname, ', ') INTO missing
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relname = ANY (expected) AND NOT c.relrowsecurity;
  IF missing IS NOT NULL THEN RAISE EXCEPTION 'Self-check failed, RLS not enabled on: %', missing; END IF;

  SELECT string_agg(t, ', ') INTO missing FROM unnest(expected) t
   WHERE NOT EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = t AND p.policyname = 'cms_admin_all');
  IF missing IS NOT NULL THEN RAISE EXCEPTION 'Self-check failed, admin policy missing on: %', missing; END IF;

  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename IN ('form_submissions', 'media_items') AND cmd = 'SELECT' AND 'anon' = ANY (roles)) THEN
    RAISE EXCEPTION 'Self-check failed: anonymous read access to form_submissions/media_items';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'media') THEN
    RAISE EXCEPTION 'Self-check failed: storage bucket "media" missing';
  END IF;
END
$$;

INSERT INTO cms_private.applied_migrations (id) VALUES ('20261221000000_cms_foundation') ON CONFLICT (id) DO NOTHING;

COMMIT;
