import pg from 'pg'
import { mkdirSync } from 'node:fs'
import { config } from './config.ts'

export type Row = Record<string, any>
export type Q = (sql: string, params?: any[]) => Promise<Row[]>

const schema = `
create table if not exists users(
  id uuid primary key default gen_random_uuid(), google_sub text unique, email text not null, name text not null default '',
  plan text not null default 'free', credits int not null, credits_reset_at timestamptz not null default now() + interval '1 month',
  created_at timestamptz not null default now());
create table if not exists sessions(token_hash text primary key, user_id uuid not null references users on delete cascade, expires_at timestamptz not null);
create table if not exists oauth_states(state text primary key, kind text not null, user_id uuid references users on delete cascade, expires_at timestamptz not null);
create table if not exists connections(
  id uuid primary key default gen_random_uuid(), user_id uuid not null references users on delete cascade, platform text not null,
  external_id text not null, name text not null, token_enc text, refresh_enc text, token_expires_at timestamptz,
  meta jsonb not null default '{}', status text not null default 'ok', created_at timestamptz not null default now(), unique(user_id, platform, external_id));
create table if not exists api_keys(id uuid primary key default gen_random_uuid(), user_id uuid not null references users on delete cascade,
  name text not null, hash text not null unique, prefix text not null, last_used_at timestamptz, created_at timestamptz not null default now());
create table if not exists oauth_clients(id text primary key, name text not null, redirect_uris text[] not null, created_at timestamptz not null default now());
create table if not exists oauth_codes(code text primary key, client_id text not null references oauth_clients on delete cascade, user_id uuid not null references users on delete cascade, redirect_uri text not null, challenge text not null, expires_at timestamptz not null);
create table if not exists oauth_tokens(hash text primary key, kind text not null, client_id text not null references oauth_clients on delete cascade, user_id uuid not null references users on delete cascade, expires_at timestamptz not null, created_at timestamptz not null default now());
create table if not exists credit_ledger(id bigserial primary key, user_id uuid not null references users on delete cascade, delta int not null, reason text not null, created_at timestamptz not null default now());
create table if not exists subscriptions(id text primary key, user_id uuid not null references users on delete cascade, plan text not null, status text not null, cancel_at_end boolean not null default false, updated_at timestamptz not null default now());
create table if not exists webhook_events(id text primary key, created_at timestamptz not null default now());
create table if not exists cache(key text primary key, value jsonb not null, expires_at timestamptz not null);
create table if not exists quota(day text not null, bucket text not null, used int not null, primary key(day, bucket));
create table if not exists ideas(id uuid primary key default gen_random_uuid(), user_id uuid not null references users on delete cascade, title text not null, notes text not null default '', status text not null default 'idea', due date, created_at timestamptz not null default now());
create table if not exists competitors(user_id uuid not null references users on delete cascade, channel_id text not null, created_at timestamptz not null default now(), primary key(user_id, channel_id));
create table if not exists uploads(id uuid primary key default gen_random_uuid(), user_id uuid not null references users on delete cascade, path text not null, size bigint not null, type text not null, kind text not null, created_at timestamptz not null default now());
create table if not exists posts(
  id uuid primary key default gen_random_uuid(), user_id uuid not null references users on delete cascade, title text not null, description text not null default '',
  tags text[] not null default '{}', visibility text not null default 'public', made_for_kids boolean not null default false, contains_synthetic boolean not null default false,
  file_path text not null, file_size bigint not null, file_type text not null, thumb_path text, thumb_type text, state text not null default 'draft', publish_at timestamptz, created_at timestamptz not null default now());
create table if not exists post_targets(
  id uuid primary key default gen_random_uuid(), post_id uuid not null references posts on delete cascade, connection_id uuid references connections on delete set null,
  platform text not null, account_name text not null, status text not null default 'waiting', external_id text, url text, error text, started_at timestamptz, finished_at timestamptz);
create index if not exists targets_waiting on post_targets(status);
create index if not exists posts_user on posts(user_id, created_at desc);
`
let query: Q
let transact: <T>(fn: (q: Q) => Promise<T>) => Promise<T>
export let closeDb: () => Promise<void>

if (config.databaseUrl) {
  const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10 })
  query = async (s, p) => (await pool.query(s, p)).rows
  transact = async fn => {
    const c = await pool.connect()
    try {
      await c.query('begin')
      const r = await fn(async (s, p) => (await c.query(s, p)).rows)
      await c.query('commit')
      return r
    } catch (e) { await c.query('rollback'); throw e } finally { c.release() }
  }
  closeDb = () => pool.end()
  await pool.query(schema)
} else {
  const { PGlite } = await import('@electric-sql/pglite')
  const mem = config.dataDir === 'memory'
  if (!mem) mkdirSync(config.dataDir, { recursive: true })
  const lite = mem ? new PGlite() : new PGlite(config.dataDir)
  query = async (s, p) => (await lite.query<Row>(s, p)).rows
  transact = fn => lite.transaction(t => fn(async (s, p) => (await t.query<Row>(s, p)).rows)) as any
  closeDb = () => lite.close()
  await lite.exec(schema)
}
export const q: Q = (s, p) => query(s, p)
export const tx = <T>(fn: (q: Q) => Promise<T>) => transact(fn)

/** Shared cache. Nothing from YouTube is kept longer than a day, well inside its 30-day storage limit. */
export async function cached<T>(key: string, minutes: number, load: () => Promise<T>): Promise<{ value: T; hit: boolean }> {
  const [row] = await q('select value from cache where key=$1 and expires_at>now()', [key])
  if (row) return { value: row.value, hit: true }
  const value = await load()
  await q(`insert into cache values($1,$2,now()+make_interval(mins=>$3)) on conflict(key) do update set value=excluded.value, expires_at=excluded.expires_at`, [key, JSON.stringify(value), minutes])
  return { value, hit: false }
}
