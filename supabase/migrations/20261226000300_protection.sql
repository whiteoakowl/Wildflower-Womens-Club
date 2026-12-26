-- Protection: spam sign-ups and posts, error records, and backups. Safe to run more than once. Changes no member data.

-- Sign-ups -----------------------------------------------------------------------
-- The site hands out a ticket after its own checks. Supabase Auth asks before_user_created() before it adds an account, so
-- nobody can skip the form and create accounts with the public key. Turn it on under Authentication > Hooks (docs/DEPLOYMENT.md).
create table if not exists private.signup_tickets (id uuid primary key default gen_random_uuid(), email text not null, created_at timestamptz not null default now());
create table if not exists public.blocked_emails (id uuid primary key default gen_random_uuid(), address text not null unique check (address = lower(trim(address)) and char_length(address) between 4 and 200), note text, created_at timestamptz not null default now());
insert into public.blocked_emails(address, note) select d, 'Throwaway email service' from unnest(array['mailinator.com','guerrillamail.com','guerrillamail.net','guerrillamail.org','guerrillamail.biz','guerrillamailblock.com','sharklasers.com','grr.la','10minutemail.com','10minutemail.net','20minutemail.com','tempmail.com','temp-mail.org','temp-mail.io','tempmail.net','tempmailo.com','tempr.email','tempail.com','tmpmail.org','tmpmail.net','throwawaymail.com','trashmail.com','trashmail.de','trashmail.net','yopmail.com','yopmail.net','yopmail.fr','getnada.com','nada.email','maildrop.cc','mailnesia.com','mailcatch.com','mailnull.com','mintemail.com','mohmal.com','moakt.com','moakt.cc','dispostable.com','discard.email','discardmail.com','fakeinbox.com','fakemail.net','emailondeck.com','emailfake.com','email-fake.com','generator.email','spambog.com','spam4.me','spamgourmet.com','spamex.com','burnermail.io','mytemp.email','inboxkitten.com','mail-temp.com','minuteinbox.com','tempinbox.com','tempmailaddress.com','1secmail.com','1secmail.net','1secmail.org','dropmail.me','harakirimail.com','luxusmail.org','mailpoof.com','anonbox.net','crazymailing.com','wegwerfmail.de','byom.de','einrot.com','getairmail.com','mailtemp.net','tempemail.co','linshiyouxiang.net']) d on conflict do nothing;

create or replace function private.email_blocked(p_email text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocked_emails b where b.address = lower(trim(p_email)) or lower(trim(p_email)) like '%@' || b.address or lower(trim(p_email)) like '%.' || b.address) $$;
create or replace function private.tidy_address() returns trigger language plpgsql set search_path = '' as $$ begin new.address := ltrim(lower(trim(new.address)), '@'); return new; end $$;
drop trigger if exists tidy on public.blocked_emails; create trigger tidy before insert or update on public.blocked_emails for each row execute function private.tidy_address();
create or replace function public.signup_ticket(p_email text) returns uuid language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  if private.email_blocked(p_email) then raise exception 'Please use an email address you check regularly. That one cannot be used here.'; end if;
  insert into private.signup_tickets(email) values (lower(trim(p_email))) returning id into t; return t;
end $$;
create or replace function private.before_user_created(event jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare e text := lower(trim(event #>> '{user,email}')); t text := event #>> '{user,user_metadata,ticket}'; ok boolean := false;
begin
  if t ~ '^[0-9a-f-]{36}$' then delete from private.signup_tickets where id = t::uuid and email = e and created_at > now() - interval '10 minutes'; ok := found; end if;
  if ok and not private.email_blocked(e) then return '{}'; end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'Please join from the sign-up page on our website.'));
end $$;

-- What members write ----------------------------------------------------------------
create or replace function private.link_count(p text) returns int language sql immutable set search_path = '' as $$
  select count(*)::int from regexp_matches(coalesce(p, ''), '(https?://|www\.|\m[a-z0-9-]+\.(com|net|org|io|co|shop|store|xyz|online|site|info|biz|ru|top|club|link|me|ly)\M)', 'gi') $$;
create or replace function private.forum_guard() returns trigger language plpgsql security definer set search_path = '' as $$
declare me uuid := new.author_id; is_post boolean := tg_table_name = 'forum_posts'; links int; young boolean; dup boolean;
begin
  if private.is_staff() then return new; end if;
  if tg_op = 'UPDATE' and new.body is not distinct from old.body and (not is_post or to_jsonb(new) ->> 'title' is not distinct from to_jsonb(old) ->> 'title') then return new; end if;
  -- Editing follows the same rules as posting, so a link cannot be slipped in afterwards.
  perform private.rate_limit((case tg_op when 'INSERT' then 'forum:' else 'forum-edit:' end) || me, (case tg_op when 'INSERT' then 12 else 30 end), interval '10 minutes');
  young := (select created_at from public.profiles where id = me) > now() - interval '2 days';
  links := (length(new.body) - length(replace(lower(new.body), 'http', ''))) / 4;
  if young then links := greatest(links, private.link_count(new.body)); if tg_op = 'INSERT' then perform private.rate_limit('forum-new:' || me, 20, interval '1 day'); end if; end if;
  if links > 5 or (links > 1 and young) then raise exception 'That has more links than we allow. Please remove a few and try again.'; end if;
  if tg_op = 'UPDATE' then return new; end if;
  if is_post then select exists (select 1 from public.forum_posts where author_id = me and body = new.body and created_at > now() - interval '1 day') into dup;
  else select exists (select 1 from public.forum_comments where author_id = me and body = new.body and created_at > now() - interval '1 day' and (post_id = new.post_id or char_length(new.body) > 60)) into dup; end if;
  if dup then raise exception 'You have already posted that.'; end if;
  return new;
end $$;
-- Spam accounts are mostly made for the link in the profile, so names never hold one, and "about me" holds none in the first week.
create or replace function private.profile_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or private.is_staff() then return new; end if;
  if new.display_name is distinct from old.display_name and private.link_count(new.display_name) > 0 then raise exception 'A display name cannot be a web address.'; end if;
  if new.bio is distinct from old.bio and private.link_count(new.bio) > (case when old.created_at > now() - interval '7 days' then 0 else 2 end) then raise exception 'Please leave web addresses out of your introduction for now.'; end if;
  return new;
end $$;
-- One limit for everything else a member can send. Arguments: the column that holds the member, how many, and per how long.
create or replace function private.write_limit() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or private.is_staff() then return new; end if;
  perform private.rate_limit(tg_table_name || ':' || (to_jsonb(new) ->> tg_argv[0]), tg_argv[1]::int, tg_argv[2]::interval); return new;
end $$;
do $$ declare r record; begin
  drop trigger if exists guard on public.forum_posts; create trigger guard before insert or update of title, body on public.forum_posts for each row execute function private.forum_guard();
  drop trigger if exists guard on public.forum_comments; create trigger guard before insert or update of body on public.forum_comments for each row execute function private.forum_guard();
  drop trigger if exists guard on public.profiles; create trigger guard before update of display_name, bio on public.profiles for each row execute function private.profile_guard();
  for r in select * from (values ('badge_requests','user_id',5,'1 day'), ('custom_badge_proposals','user_id',5,'1 day'), ('forum_reports','reporter_id',20,'1 day'), ('event_reports','reporter_id',10,'1 day'), ('events','organizer_id',10,'1 day'), ('forum_reactions','user_id',60,'10 minutes')) v(t, col, n, per) loop
    execute format('drop trigger if exists write_limit on public.%I; create trigger write_limit before insert on public.%I for each row execute function private.write_limit(%L, %L, %L)', r.t, r.t, r.col, r.n, r.per);
  end loop;
end $$;
create or replace function private.may_upload() returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_staff() or (select count(*) from storage.objects where owner_id = (select auth.uid())::text and created_at > now() - interval '1 hour') < 120 $$;
alter policy "members add own files" on storage.objects with check (bucket_id in ('avatars','member-uploads','forum-photos','event-photos') and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.is_active_member()) and (select private.may_upload()));

-- One button for staff: shuts the account out and hides everything it posted. Lifting the suspension and restoring posts undoes it.
create or replace function public.remove_spammer(p_user uuid) returns int language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_staff(); n int; k int;
begin
  if p_user = me or exists (select 1 from public.user_roles where user_id = p_user) then raise exception 'Staff accounts cannot be removed this way.'; end if;
  update public.profiles set suspended_until = now() + interval '100 years', suspended_reason = 'Spam', visibility = 'private' where id = p_user; if not found then raise exception 'Not found.'; end if;
  update public.forum_posts set status = 'hidden' where author_id = p_user and status = 'visible'; get diagnostics n = row_count;
  update public.forum_comments set status = 'hidden' where author_id = p_user and status = 'visible'; get diagnostics k = row_count;
  update public.events set status = 'rejected' where organizer_id = p_user and status in ('pending', 'draft');
  insert into public.audit_logs(actor_id, action, entity, entity_id, changes) values (me, 'remove_spammer', 'profiles', p_user::text, jsonb_build_object('hidden', n + k)); return n + k;
end $$;

-- Errors ----------------------------------------------------------------------------
create table if not exists public.site_errors (id uuid primary key default gen_random_uuid(), fingerprint text not null unique, message text not null, place text not null, times int not null default 1, first_at timestamptz not null default now(), last_at timestamptz not null default now(), resolved_at timestamptz);
insert into public.email_templates(key, name, subject, body, is_optional) values ('site_error', 'Website problem (administrators)', 'Something on the website needs a look', E'Hello {{name}},\n\n{{title}}\n\n{{body}}\n\nOpen Site health in the admin portal to see it.', true) on conflict (key) do nothing;
create or replace function public.record_site_error(p_message text, p_place text) returns void language plpgsql security definer set search_path = '' as $$
declare f text := md5(p_place || '|' || regexp_replace(p_message, '[0-9a-f-]{8,}|\d+', '#', 'g')); fresh boolean; r record;
begin
  select e.resolved_at is not null into fresh from public.site_errors e where e.fingerprint = f; fresh := coalesce(fresh, true);
  if (select count(*) from public.site_errors) > 500 and not exists (select 1 from public.site_errors where fingerprint = f) then return; end if;
  insert into public.site_errors(fingerprint, message, place) values (f, left(p_message, 600), left(p_place, 200))
    on conflict (fingerprint) do update set times = public.site_errors.times + 1, last_at = now(), message = excluded.message, resolved_at = null;
  -- One notice for a new problem, and never more than five an hour.
  if fresh and (select count(*) from private.rate_events where bucket = 'site_error' and created_at > now() - interval '1 hour') < 5 then
    insert into private.rate_events(bucket) values ('site_error');
    for r in select user_id from public.user_roles where role = 'admin' loop perform private.notify(r.user_id, 'site_error', 'A page on the website had a problem', left(p_place, 200), '/admin/health'); end loop;
  end if;
end $$;

-- Backups ---------------------------------------------------------------------------
-- The scheduled job copies every table to a private bucket. Passwords are left out, so a stolen copy cannot be used to sign in.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types) values ('backups', 'backups', false, 104857600, array['application/gzip']) on conflict (id) do nothing;
create or replace function public.backup_tables() returns setof text language sql stable security definer set search_path = '' as $$
  select 'auth.users' union all select c.relname::text from pg_catalog.pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname <> 'site_errors' order by 1 $$;
create or replace function public.backup_rows(p_table text, p_offset int, p_limit int) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare keys text; cols text; out jsonb;
begin
  if p_table = 'auth.users' then
    select coalesce(jsonb_agg(to_jsonb(u)), '[]') into out from (select id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data - 'ticket' as raw_user_meta_data, created_at from auth.users order by id offset p_offset limit p_limit) u; return out;
  end if;
  if not exists (select 1 from public.backup_tables() t where t = p_table) then raise exception 'Unknown table'; end if;
  select string_agg(format('%I', a.attname), ', ' order by a.attnum) into cols from pg_catalog.pg_attribute a where a.attrelid = format('public.%I', p_table)::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = '';
  select string_agg(format('%I', a.attname), ', ') into keys from pg_catalog.pg_index i join pg_catalog.pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey) where i.indrelid = format('public.%I', p_table)::regclass and i.indisprimary;
  execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from (select %s from public.%I order by %s offset $1 limit $2) x', cols, p_table, coalesce(keys, 'ctid')) into out using p_offset, p_limit;
  return out;
end $$;
-- Clears what is only needed for a short time, visitor addresses included.
create or replace function public.housekeeping() returns void language sql security definer set search_path = '' as $$
  delete from private.rate_events where created_at < now() - interval '2 days';
  delete from private.signup_tickets where created_at < now() - interval '1 day';
  delete from public.site_errors where last_at < now() - interval '90 days' $$;

-- Who may do what -------------------------------------------------------------------
alter table public.blocked_emails enable row level security; alter table public.site_errors enable row level security;
revoke all on public.blocked_emails, public.site_errors from anon, authenticated; grant all on public.blocked_emails, public.site_errors to service_role;
grant select, insert, update, delete on public.blocked_emails to authenticated; grant select on public.site_errors to authenticated; grant update (resolved_at) on public.site_errors to authenticated;
drop policy if exists admin_all on public.blocked_emails; create policy admin_all on public.blocked_emails for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists admin_all on public.site_errors; create policy admin_all on public.site_errors for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop trigger if exists audit on public.blocked_emails; create trigger audit after insert or update or delete on public.blocked_emails for each row execute function private.audit();
revoke all on function public.signup_ticket(text), public.record_site_error(text, text), public.backup_tables(), public.backup_rows(text, int, int), public.housekeeping(), public.remove_spammer(uuid) from public, anon, authenticated;
revoke all on function private.email_blocked(text), private.tidy_address(), private.before_user_created(jsonb), private.link_count(text), private.profile_guard(), private.write_limit(), private.may_upload() from public, anon, authenticated;
grant execute on function public.signup_ticket(text), public.record_site_error(text, text), public.backup_tables(), public.backup_rows(text, int, int), public.housekeeping() to service_role;
grant execute on function public.remove_spammer(uuid), private.may_upload() to authenticated;
grant usage on schema private to supabase_auth_admin; grant execute on function private.before_user_created(jsonb) to supabase_auth_admin;
notify pgrst, 'reload schema';
