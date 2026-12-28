-- Shutting someone out, sign-in limits, private details, and saves that cannot stop halfway. Safe to run more than once. Changes no member data.

-- Shutting someone out ----------------------------------------------------------------
-- A suspended or closed account has no powers and no paid features, whatever roles or plan it holds. Its history stays.
create or replace function private.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role = 'admin') and private.is_active_member() $$;
create or replace function private.is_staff() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role in ('admin','moderator')) and private.is_active_member() $$;
create or replace function private.has_feature(p_feature text) returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_active_member() and private.user_has_feature((select auth.uid()), p_feature) $$;
-- Suspending an account also stops it from signing in and ends every session it has open. Lifting the suspension lets it sign in again.
create or replace function private.enforce_suspension() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update auth.users set banned_until = new.suspended_until where id = new.id;
  if new.suspended_until > now() then delete from auth.sessions where user_id = new.id; end if; return null;
end $$;
drop trigger if exists enforce_suspension on public.profiles;
create trigger enforce_suspension after update of suspended_until on public.profiles for each row when (old.suspended_until is distinct from new.suspended_until) execute function private.enforce_suspension();
update auth.users u set banned_until = p.suspended_until from public.profiles p where p.id = u.id and p.suspended_until > now() and u.banned_until is distinct from p.suspended_until;
delete from auth.sessions s using public.profiles p where p.id = s.user_id and p.suspended_until > now();
-- A sign-in pass lasts an hour on its own. The data service asks this before each request, so a pass from an ended session stops working at once.
create or replace function private.check_session() returns void language plpgsql stable security definer set search_path = '' as $$
declare c jsonb := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
begin
  if c ->> 'role' = 'authenticated' and c ->> 'session_id' is not null and not exists (select 1 from auth.sessions where id = (c ->> 'session_id')::uuid) then
    raise sqlstate 'PT401' using message = 'Please sign in again.';
  end if;
end $$;
revoke all on function private.enforce_suspension(), private.check_session() from public, anon, authenticated;
grant execute on function private.check_session() to anon, authenticated, service_role;
alter role authenticator set pgrst.db_pre_request = 'private.check_session';

-- Password guessing ----------------------------------------------------------------------
-- Ten tries for one account in fifteen minutes, from anywhere. A successful sign-in clears the count.
create or replace function public.login_try(p_email text) returns void language plpgsql security definer set search_path = '' as $$
declare b text := 'login:' || md5(lower(trim(p_email)));
begin
  perform pg_advisory_xact_lock(hashtextextended(b, 0)); delete from private.rate_events where bucket = b and created_at < now() - interval '15 minutes';
  if (select count(*) from private.rate_events where bucket = b) >= 10 then raise exception 'For safety, sign-in to this account is paused for a few minutes. Please try again later, or choose "Forgot your password?".'; end if;
  insert into private.rate_events(bucket) values (b);
end $$;
create or replace function public.login_ok(p_email text) returns void language sql security definer set search_path = '' as $$ delete from private.rate_events where bucket = 'login:' || md5(lower(trim(p_email))) $$;
revoke all on function public.login_try(text), public.login_ok(text) from public, anon, authenticated;
grant execute on function public.login_try(text), public.login_ok(text) to service_role;

-- Private member details --------------------------------------------------------------------
-- Moderators no longer read whole profiles. They get what moderating needs, plus the city a member has chosen to share.
drop policy if exists can_select on public.profiles;
create policy can_select on public.profiles for select to authenticated using (id = (select auth.uid()) or (select private.is_admin()));
create or replace function public.staff_members() returns table (id uuid, display_name text, created_at timestamptz, suspended_until timestamptz, suspended_reason text, city text, state_code text) language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_staff();
  return query select p.id, p.display_name, p.created_at, p.suspended_until, p.suspended_reason, c.city, c.state_code::text from public.profiles p left join public.member_cards c on c.id = p.id where p.deleted_at is null;
end $$;
revoke all on function public.staff_members() from public, anon, authenticated; grant execute on function public.staff_members() to authenticated;

-- Saves that belong together ------------------------------------------------------------------
-- Both run with the member's own permissions, so every access rule still applies.
create or replace function public.save_meetup(p_id uuid, p_row jsonb, p_private jsonb) returns uuid language plpgsql set search_path = '' as $$
declare e uuid := coalesce(p_id, gen_random_uuid()); r record;
begin
  select * into r from jsonb_to_record(p_row) as x(title text, description text, kind text, starts_at timestamptz, ends_at timestamptz, timezone text, is_online boolean, venue_name text, state_code text, city text, capacity int, photo_path text, status text);
  if p_id is null then
    insert into public.events(id, organizer_id, title, description, kind, starts_at, ends_at, timezone, is_online, venue_name, state_code, city, capacity, photo_path, status)
      values (e, (select auth.uid()), r.title, r.description, r.kind, r.starts_at, r.ends_at, r.timezone, r.is_online, r.venue_name, r.state_code, r.city, r.capacity, r.photo_path, r.status);
  else
    update public.events set title = r.title, description = r.description, kind = r.kind, starts_at = r.starts_at, ends_at = r.ends_at, timezone = r.timezone, is_online = r.is_online, venue_name = r.venue_name, state_code = r.state_code, city = r.city, capacity = r.capacity, photo_path = r.photo_path, status = case when status in ('draft','rejected') then r.status else status end where id = e;
    if not found then raise exception 'This event can no longer be changed.'; end if;
  end if;
  update public.event_private_details set address = p_private ->> 'address', online_url = p_private ->> 'online_url', notes = p_private ->> 'notes' where event_id = e;
  if not found then insert into public.event_private_details(event_id, address, online_url, notes) values (e, p_private ->> 'address', p_private ->> 'online_url', p_private ->> 'notes'); end if;
  return e;
end $$;
create or replace function public.save_order(p_id uuid, p_status text, p_note text) returns void language plpgsql set search_path = '' as $$
begin
  perform private.require_admin();
  update public.orders set status = coalesce(p_status, status) where id = p_id; if not found then raise exception 'Not found.'; end if;
  insert into public.order_notes(order_id, note) values (p_id, p_note) on conflict (order_id) do update set note = excluded.note;
end $$;
revoke all on function public.save_meetup(uuid, jsonb, jsonb), public.save_order(uuid, text, text) from public, anon, authenticated;
grant execute on function public.save_meetup(uuid, jsonb, jsonb), public.save_order(uuid, text, text) to authenticated;
grant execute on function private.require_admin() to authenticated;

-- One order per press of the button ---------------------------------------------------------------
alter table public.orders add column if not exists request_key uuid;
create unique index if not exists orders_one_per_request on public.orders(user_id, request_key) where request_key is not null;
create or replace function public.create_order_once(p_user uuid, p_email text, p_items jsonb, p_key uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare o uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text || p_key::text, 0));
  update public.orders set request_key = null where user_id = p_user and request_key = p_key and status = 'expired'; -- that try failed, so this is a fresh one
  select id into o from public.orders where user_id = p_user and request_key = p_key; if o is not null then return jsonb_build_object('id', o, 'is_new', false); end if;
  o := public.create_order(p_user, p_email, p_items); update public.orders set request_key = p_key where id = o; return jsonb_build_object('id', o, 'is_new', true);
end $$;
revoke all on function public.create_order_once(uuid, text, jsonb, uuid) from public, anon, authenticated; grant execute on function public.create_order_once(uuid, text, jsonb, uuid) to service_role;
notify pgrst, 'reload config'; notify pgrst, 'reload schema';
