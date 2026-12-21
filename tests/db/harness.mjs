// Replays the project's migrations into PGlite with minimal Supabase stubs
// (auth schema, storage schema, anon/authenticated roles) and exposes helpers
// for running queries as a specific user under RLS.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import fs from 'node:fs';
import path from 'node:path';

const BOOTSTRAP = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
-- Canlıdaki gibi: yeni tablolara kendiliğinden izin verilmez; her migration kendi grant'ini yazar.
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
create schema auth;
create table auth.users(id uuid primary key, email text, encrypted_password text, raw_user_meta_data jsonb not null default '{}'::jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
create schema storage;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated;
grant select, insert, update, delete on storage.objects to anon, authenticated;
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant execute on function storage.foldername(text) to anon, authenticated;
`;

export async function createDb(migrationsDir) {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(BOOTSTRAP);
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    try { await db.exec(sql); }
    catch (error) { throw new Error(`Migration ${file} failed: ${error.message}`); }
  }
  return { db, files };
}

/** Run fn inside a transaction as the given role/user, then roll back nothing (commit). */
export async function as(db, userId, sql, params = []) {
  const role = userId ? 'authenticated' : 'anon';
  await db.exec('reset role');
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId ?? '']);
  await db.exec(`set role ${role}`);
  try { return await db.query(sql, params); }
  finally { await db.exec('reset role'); }
}

export async function createUser(db, { id, email, username, fullName, password = 'secret123' }) {
  await db.exec('reset role');
  await db.query(
    `insert into auth.users(id, email, encrypted_password, raw_user_meta_data)
     values ($1, $2, extensions.crypt($3, extensions.gen_salt('bf')), jsonb_build_object('username', $4::text, 'full_name', $5::text))`,
    [id, email, password, username, fullName],
  );
}
