// Turns a downloaded backup into SQL that puts everything back into a project where the migrations have run.
// Usage: node scripts/restore-backup.mjs wilderwyn-backup-….jsonl.gz > restore.sql (name every file when the backup has more than one), then psql "CONNECTION STRING" -v ON_ERROR_STOP=1 -f restore.sql
// It REPLACES what those tables hold, so run it on a new project, look around, and only then point the site at it.
// Members sign in again by choosing a new password with "Forgot password". Photos and other uploads are put back by scripts/restore-files.mjs.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
const files = process.argv.slice(2).map((f) => ({ f, text: gunzipSync(readFileSync(f)).toString('utf8') })); if (!files.length) throw new Error('Name the backup file.'); let b;
if (files[0].text.startsWith('{"t":')) { b = { at: Date.now(), tables: {} }; for (const { text } of files) for (const l of text.split('\n').filter(Boolean)) { const x = JSON.parse(l); if (x.rows.length !== x.n) throw new Error(`${x.t}: some rows are missing.`); (b.tables[x.t] ??= []).push(...x.rows); } if (!b.tables['auth.users'] || !b.tables.user_roles) throw new Error('Part of the backup is missing. Name every file.'); }
else { b = JSON.parse(files[0].text); if (b.format !== 1) throw new Error('This is not a club backup.'); }
const id = (s) => { if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error(`Unexpected name: ${s}`); return `"${s}"`; }, lit = (v) => `'${JSON.stringify(v).replace(/'/g, "''")}'`;
const out = process.stdout, names = Object.keys(b.tables).filter((t) => t !== 'auth.users');
out.write(`-- Club backup, prepared ${new Date(b.at).toISOString()}\nbegin;\nset local standard_conforming_strings = on;\nset local session_replication_role = replica;\ntruncate ${names.map((t) => `public.${id(t)}`).join(', ')} cascade;\n`);
const chunk = (rows, n = 500) => Array.from({ length: Math.ceil(rows.length / n) }, (_, i) => rows.slice(i * n, i * n + n));
for (const rows of chunk(b.tables['auth.users'])) out.write(`with r as (select * from jsonb_populate_recordset(null::auth.users, ${lit(rows)}::jsonb)), u as (
  insert into auth.users(instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new)
  select '00000000-0000-0000-0000-000000000000', id, aud, role, email, '', email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, now(), '', '', '', '' from r on conflict (id) do nothing returning id, email, created_at)
insert into auth.identities(provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at) select id::text, id, jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true), 'email', now(), created_at, now() from u;\n`);
for (const t of names) for (const rows of chunk(b.tables[t])) { const cols = Object.keys(rows[0]).map(id).join(', '); out.write(`insert into public.${id(t)}(${cols}) overriding system value select ${cols} from jsonb_populate_recordset(null::public.${id(t)}, ${lit(rows)}::jsonb);\n`); }
// Copies made before the member list had its own table: fill it from the profiles.
if (!b.tables.member_cards) out.write(`set local session_replication_role = origin;\nupdate public.profiles set display_name = display_name;\n`);
out.write(`do $$ declare r record; begin for r in select c.relname t, a.attname c from pg_class c join pg_attribute a on a.attrelid = c.oid where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attidentity <> '' loop
  execute format('select setval(pg_get_serial_sequence(%L, %L), coalesce((select max(%I) from public.%I), 0) + 1, false)', 'public.' || r.t, r.c, r.c, r.t); end loop; end $$;\ncommit;\n`);
