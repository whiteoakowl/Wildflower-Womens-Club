-- Backups that check themselves, keep a record, copy uploaded files, and practice a restore. Safe to run more than once. Changes no member data.
-- Only the server's own key can use anything in this file.

create table if not exists public.backups (
  id uuid primary key default gen_random_uuid(), kind text not null check (kind in ('backup','practice')), status text not null default 'running' check (status in ('running','passed','failed')), by_hand boolean not null default false,
  started_at timestamptz not null default now(), finished_at timestamptz, checked_at timestamptz, row_counts jsonb not null default '{}', size_bytes bigint not null default 0,
  tables_passed int not null default 0, tables_failed int not null default 0, failures text[] not null default '{}', error text,
  source_id uuid references public.backups(id) on delete set null, -- for a practice restore: the backup it used
  parts jsonb not null default '[]', state jsonb not null default '{}', tries int not null default 0, locked_until timestamptz, removed_at timestamptz,
  report_status int, report_tries int not null default 0, reported_at timestamptz
);
create unique index if not exists backups_one_at_a_time on public.backups ((true)) where status = 'running';
create index if not exists backups_started on public.backups(started_at desc); create index if not exists backups_source_id_fk on public.backups(source_id);
-- One line for each uploaded file that has been copied. A file is copied once, and again only when it changes.
create table if not exists public.backup_files (
  bucket text not null, path text not null, version text not null, copy text not null, sha256 text not null, size_bytes bigint not null, mime_type text, copied_at timestamptz not null default now(), last_seen_at timestamptz not null default now(),
  primary key (bucket, path, version)
);
alter table public.backups enable row level security; alter table public.backup_files enable row level security;
revoke all on public.backups, public.backup_files from public, anon, authenticated; grant all on public.backups, public.backup_files to service_role;
drop policy if exists nobody on public.backups; create policy nobody on public.backups for all to anon, authenticated using (false) with check (false);
drop policy if exists nobody on public.backup_files; create policy nobody on public.backup_files for all to anon, authenticated using (false) with check (false);
update storage.buckets set public = false where id = 'backups' and public;

-- What is copied ----------------------------------------------------------------------------
create or replace function public.backup_tables() returns setof text language sql stable security definer set search_path = '' as $$
  select 'auth.users' union all select c.relname::text from pg_catalog.pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p') and not c.relispartition order by 1 $$;
-- Columns worth copying: not the ones the database works out itself, and never one that holds a password or a key.
create or replace function private.backup_columns(p_table text) returns text[] language sql stable security definer set search_path = '' as $$
  select array_agg(a.attname::text order by a.attnum) from pg_catalog.pg_attribute a where a.attrelid = format('public.%I', p_table)::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
    and a.attname !~* '(secret|password|passwd|api_?key|access_token|refresh_token|private_key)' $$;
create or replace function private.key_columns(p_table text) returns text[] language sql stable security definer set search_path = '' as $$
  select array_agg(a.attname::text order by array_position(i.indkey::int2[], a.attnum)) from pg_catalog.pg_index i join pg_catalog.pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey) where i.indrelid = format('public.%I', p_table)::regclass and i.indisprimary $$;
-- One page of rows, as text so that nothing is rounded on the way. Pages continue after the last key, so rows added meanwhile cannot shift them.
create or replace function public.backup_page(p_table text, p_after jsonb, p_limit int) returns table (page text, n int, next jsonb) language plpgsql stable security definer set search_path = '' as $$
declare cols text; keys text; ks text[];
begin
  if p_table = 'auth.users' then
    return query with r as (select u.id, u.aud, u.role, u.email, u.email_confirmed_at, u.raw_app_meta_data, u.raw_user_meta_data - 'ticket' as raw_user_meta_data, u.created_at from auth.users u where p_after is null or u.id > (p_after ->> 'id')::uuid order by u.id limit p_limit)
      select coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]')::text, count(*)::int, (select jsonb_build_object('id', l.id) from r l order by l.id desc limit 1) from r; return;
  end if;
  if not exists (select 1 from public.backup_tables() t where t = p_table) then raise exception 'Unknown table'; end if;
  ks := private.key_columns(p_table); if ks is null then raise exception 'Table % has no primary key, so it cannot be copied safely', p_table; end if;
  select string_agg(format('%I', c), ', ') into cols from unnest(private.backup_columns(p_table)) c; select string_agg(format('%I', c), ', ') into keys from unnest(ks) c;
  return query execute format('with r as materialized (select %1$s from public.%2$I %3$s order by %4$s limit $2), o as (select to_jsonb(r) j, row_number() over (order by %4$s) i from r)
    select coalesce(jsonb_agg(j order by i), ''[]'')::text, count(*)::int, (select jsonb_object_agg(k, x.j -> k) from o x, unnest($3::text[]) k where x.i = (select max(i) from o)) from o',
    cols, p_table, case when p_after is null then '' else format('where (%s) > (select %s from jsonb_populate_record(null::public.%I, $1))', keys, keys, p_table) end, keys) using p_after, p_limit, ks;
end $$;
-- Marks the uploads that still exist, and lists the ones that have no copy yet.
create or replace function public.backup_files_todo(p_skip text[], p_limit int) returns table (bucket text, path text, version text, mime_type text) language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.backup_files f set last_seen_at = now() from storage.objects o where o.bucket_id = f.bucket and o.name = f.path and coalesce(o.version, o.updated_at::text) = f.version and f.last_seen_at < now() - interval '1 hour';
  return query select o.bucket_id, o.name, coalesce(o.version, o.updated_at::text), o.metadata ->> 'mimetype' from storage.objects o where o.bucket_id <> 'backups' and o.metadata is not null and not (o.bucket_id || '/' || o.name = any(p_skip))
    and not exists (select 1 from public.backup_files f where f.bucket = o.bucket_id and f.path = o.name and f.version = coalesce(o.version, o.updated_at::text)) order by 1, 2 limit p_limit;
end $$;

-- Whose turn it is ----------------------------------------------------------------------------
-- Hands the unfinished run to one worker at a time, or starts one. p_start: 'backup' or 'practice' when asked for; null means carry on, and start whatever is overdue.
create or replace function public.backup_claim(p_start text, p_by_hand boolean) returns setof public.backups language plpgsql security definer set search_path = '' as $$
declare r public.backups; want text := p_start; src uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('backup_claim', 0));
  select * into r from public.backups where status = 'running' for update;
  if found then
    if r.locked_until > now() then return; end if;
    return query update public.backups set locked_until = now() + interval '100 seconds' where id = r.id returning *; return;
  end if;
  if want is null and not exists (select 1 from public.backups where kind = 'backup' and started_at > now() - interval '25 hours') then want := 'backup'; end if;
  if want is null and not exists (select 1 from public.backups where kind = 'practice' and (started_at > now() - interval '1 day' or (status = 'passed' and started_at >= date_trunc('month', now())))) then want := 'practice'; end if;
  if want is null then return; end if;
  if want = 'practice' then select id into src from public.backups where kind = 'backup' and status = 'passed' and removed_at is null order by started_at desc limit 1; if src is null then return; end if; end if;
  return query insert into public.backups(kind, by_hand, source_id, locked_until) values (want, p_by_hand, src, now() + interval '100 seconds') returning *;
end $$;
-- Which copies may go: older than 30 days, except the first good one of each month for a year. The newest good one always stays, and so does any copy in use.
create or replace function public.backup_expired() returns setof uuid language sql stable security definer set search_path = '' as $$
  with g as (select id, started_at, row_number() over (order by started_at desc) newest, row_number() over (partition by date_trunc('month', started_at at time zone 'UTC') order by started_at) first from public.backups where kind = 'backup' and status = 'passed' and removed_at is null)
  select b.id from public.backups b left join g using (id) where b.kind = 'backup' and b.status <> 'running' and b.removed_at is null and b.started_at < now() - interval '30 days'
    and g.newest is distinct from 1 and not coalesce(g.first = 1 and b.started_at > now() - interval '1 year', false) and not exists (select 1 from public.backups p where p.source_id = b.id and p.status = 'running') $$;
-- Copies of uploads that were removed from the site before the oldest backup that is still kept.
create or replace function public.backup_files_expired() returns setof text language sql stable security definer set search_path = '' as $$
  select f.copy from public.backup_files f group by f.copy having max(f.last_seen_at) < (select min(started_at) from public.backups where kind = 'backup' and status = 'passed' and removed_at is null) $$;

-- Practice restore --------------------------------------------------------------------------------
-- Works only in its own locked area. Nothing here can write to a real table.
create schema if not exists backup_practice; revoke all on schema backup_practice from public, anon, authenticated, service_role;
create or replace function public.practice_load(p_table text, p_rows text) returns int language plpgsql security definer set search_path = '' as $$
declare j jsonb := p_rows::jsonb; cols text; sel text; keys text; bad int;
begin
  if p_table = 'auth.users' then
    create table if not exists backup_practice."auth.users" as select id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at from auth.users with no data; create unique index if not exists practice_users on backup_practice."auth.users"(id);
    insert into backup_practice."auth.users" select id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at from jsonb_populate_recordset(null::auth.users, j) on conflict do nothing;
    select count(*) into bad from jsonb_array_elements(j) e where not exists (select 1 from backup_practice."auth.users" t where t.id = (e ->> 'id')::uuid and to_jsonb(t) = e); return bad;
  end if;
  if not exists (select 1 from public.backup_tables() t where t = p_table) then raise exception 'Unknown table'; end if;
  execute format('create table if not exists backup_practice.%1$I (like public.%1$I including all)', p_table); execute format('alter table backup_practice.%I enable row level security', p_table);
  if jsonb_array_length(j) = 0 then return 0; end if;
  select string_agg(format('%I', c), ', '), string_agg(format('t.%I', c), ', ') into cols, sel from unnest(private.backup_columns(p_table)) c; select string_agg(format('%I', c), ', ') into keys from unnest(private.key_columns(p_table)) c;
  execute format('insert into backup_practice.%1$I(%2$s) overriding system value select %2$s from jsonb_populate_recordset(null::public.%1$I, $1) on conflict do nothing', p_table, cols) using j;
  -- Read every row back from the practice table and compare it with the backup.
  execute format('select count(*) from jsonb_array_elements($1) e where not exists (select 1 from backup_practice.%1$I t where (%2$s) = (select %3$s from jsonb_populate_record(null::public.%1$I, e) k) and (select to_jsonb(x) from (select %4$s) x) = e)',
    p_table, (select string_agg(format('t.%I', c), ', ') from unnest(private.key_columns(p_table)) c), (select string_agg(format('k.%I', c), ', ') from unnest(private.key_columns(p_table)) c), sel) into bad using j;
  return bad;
end $$;
create or replace function public.practice_count(p_table text) returns bigint language plpgsql stable security definer set search_path = '' as $$
declare n bigint; begin if not exists (select 1 from public.backup_tables() t where t = p_table) then raise exception 'Unknown table'; end if; execute format('select count(*) from backup_practice.%I', p_table) into n; return n; end $$;
-- Removes one practice table, or all of them.
create or replace function public.practice_clear(p_table text) returns void language plpgsql security definer set search_path = '' as $$
declare t text; begin for t in select relname from pg_catalog.pg_class where relnamespace = 'backup_practice'::regnamespace and relkind = 'r' and (p_table is null or relname = p_table) loop execute format('drop table backup_practice.%I', t); end loop; end $$;

revoke all on function private.backup_columns(text), private.key_columns(text) from public, anon, authenticated;
do $$ declare f text; begin foreach f in array array['backup_tables()','backup_page(text, jsonb, int)','backup_files_todo(text[], int)','backup_claim(text, boolean)','backup_expired()','backup_files_expired()','practice_load(text, text)','practice_count(text)','practice_clear(text)'] loop
  execute format('revoke all on function public.%s from public, anon, authenticated', f); execute format('grant execute on function public.%s to service_role', f); end loop; end $$;
drop function if exists public.backup_rows(text, int, int); -- replaced by backup_page
notify pgrst, 'reload schema';
