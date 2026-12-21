-- =============================================================================
-- PRE-FLIGHT (read-only) - run before the CMS foundation migration
-- =============================================================================
-- Changes nothing. Each query shows its expected result. Share the results
-- (you may blank out the email address).
-- =============================================================================

-- P1. Schemas outside Supabase's own system schemas. Expected: only "public".
SELECT nspname AS schema
FROM pg_namespace
WHERE nspname NOT LIKE 'pg\_%'
  AND nspname NOT IN ('information_schema', 'auth', 'storage', 'realtime', 'supabase_functions', 'extensions',
                      'graphql', 'graphql_public', 'pgsodium', 'pgsodium_masks', 'vault', 'net', 'cron',
                      'pgbouncer', 'supabase_migrations', '_realtime', '_analytics', '_supavisor')
ORDER BY 1;

-- P2. Tables, views or other relations in those schemas. Expected: no rows.
SELECT n.nspname AS schema, c.relname AS name,
       CASE c.relkind WHEN 'r' THEN 'table' WHEN 'v' THEN 'view' WHEN 'm' THEN 'materialized view'
                      WHEN 'p' THEN 'partitioned table' WHEN 'f' THEN 'foreign table' ELSE c.relkind::text END AS kind
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE c.relkind IN ('r', 'v', 'm', 'p', 'f')
  AND n.nspname NOT LIKE 'pg\_%'
  AND n.nspname NOT IN ('information_schema', 'auth', 'storage', 'realtime', 'supabase_functions', 'extensions',
                        'graphql', 'graphql_public', 'pgsodium', 'pgsodium_masks', 'vault', 'net', 'cron',
                        'pgbouncer', 'supabase_migrations', '_realtime', '_analytics', '_supavisor')
ORDER BY 1, 2;

-- P3. Functions in public / cms_private. Expected: no rows.
SELECT n.nspname AS schema, p.proname AS function
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname IN ('public', 'cms_private')
ORDER BY 1, 2;

-- P4. The existing administrator (no secrets shown). Expected: 1 row, role = admin,
--     confirmed = true, banned = false. This query only reads.
SELECT id,
       email,
       email_confirmed_at IS NOT NULL                      AS confirmed,
       raw_app_meta_data ->> 'role'                        AS role,
       coalesce(banned_until > now(), false)               AS banned,
       last_sign_in_at
FROM auth.users;
