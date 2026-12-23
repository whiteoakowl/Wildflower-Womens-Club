-- Wildflower Adventure Passport. Adds its own tables and changes none of the existing ones. Safe to run more than once.
create table if not exists public.adventure_categories (
  id uuid primary key default gen_random_uuid(), slug text not null unique check (slug ~ '^[a-z0-9-]+$'), name text not null, intro text not null default '',
  art_path text, print_art_path text, position int not null default 0, status public.publish_status not null default 'published',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.adventure_experiences (
  id uuid primary key default gen_random_uuid(), category_id uuid not null references public.adventure_categories(id) on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9-]+$' and slug not in ('book','wishlist','memories','stamps','patches','print','experiences')), title text not null check (length(title) between 3 and 120),
  description text not null default '', why text not null default '', ways text[] not null default '{}', special text[] not null default '{}', places text[] not null default '{}',
  requirements text[] not null default '{}', alternative text not null default '', safety_note text,
  art_path text, stamp_path text, patch_path text, patch_print_path text, thread_colors text[] not null default '{}',
  is_repeatable boolean not null default true, position int not null default 0, status public.publish_status not null default 'draft',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists adventure_experiences_category_idx on public.adventure_experiences(category_id, position);
create table if not exists public.adventure_downloads (
  id uuid primary key default gen_random_uuid(), experience_id uuid references public.adventure_experiences(id) on delete cascade, category_id uuid references public.adventure_categories(id) on delete cascade,
  title text not null, description text, file_path text not null, position int not null default 0, status public.publish_status not null default 'draft', created_at timestamptz not null default now()
);
create sequence if not exists private.passport_number start 1;
create table if not exists public.member_adventure_passports (
  user_id uuid primary key references public.profiles(id) on delete cascade, number text not null unique, started_on date not null default current_date, created_at timestamptz not null default now()
);
create table if not exists public.member_adventure_wishlist (
  user_id uuid not null references public.profiles(id) on delete cascade, experience_id uuid not null references public.adventure_experiences(id) on delete cascade,
  priority smallint not null default 2 check (priority between 1 and 3), planned boolean not null default false, planned_for date, note text check (length(note) <= 2000), created_at timestamptz not null default now(),
  primary key (user_id, experience_id)
);
create table if not exists public.member_completed_experiences (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, experience_id uuid not null references public.adventure_experiences(id) on delete restrict,
  completed_on date not null, location text check (length(location) <= 200), companions text check (length(companions) <= 300), journal text check (length(journal) <= 20000), favorite_memory text check (length(favorite_memory) <= 4000),
  discoveries text check (length(discoveries) <= 4000), notes text check (length(notes) <= 4000), is_favorite boolean not null default false, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists member_completed_user_idx on public.member_completed_experiences(user_id, completed_on desc);
create index if not exists member_completed_experience_idx on public.member_completed_experiences(experience_id);
create table if not exists public.member_adventure_photos (
  id uuid primary key default gen_random_uuid(), completion_id uuid not null references public.member_completed_experiences(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade,
  path text not null, position int not null default 0, created_at timestamptz not null default now()
);
create index if not exists member_adventure_photos_idx on public.member_adventure_photos(completion_id, position); create index if not exists member_adventure_photos_user_idx on public.member_adventure_photos(user_id);

-- Each member gets one passport with its own number the first time it is opened.
create or replace function public.open_passport() returns public.member_adventure_passports language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); p public.member_adventure_passports;
begin
  if me is null then raise exception 'Please sign in to continue.' using errcode = '42501'; end if;
  select * into p from public.member_adventure_passports where user_id = me; if found then return p; end if;
  insert into public.member_adventure_passports(user_id, number) values (me, 'WAP-' || lpad(nextval('private.passport_number')::text, 6, '0')) on conflict (user_id) do nothing;
  select * into p from public.member_adventure_passports where user_id = me; return p;
end $$;
create or replace function private.before_completion() returns trigger language plpgsql security definer set search_path = '' as $$
declare again boolean;
begin
  -- One day of grace, because a member may be ahead of the server's clock.
  if new.completed_on > current_date + 1 then raise exception 'That date has not happened yet. Save it to your wishlist and mark it as planned instead.'; end if;
  if tg_op = 'UPDATE' then new.user_id := old.user_id; new.experience_id := old.experience_id; new.created_at := old.created_at; return new; end if;
  select is_repeatable into again from public.adventure_experiences where id = new.experience_id;
  if not again and exists (select 1 from public.member_completed_experiences where user_id = new.user_id and experience_id = new.experience_id) then raise exception 'This one is already in your passport. Open the memory to add to it.'; end if;
  new.created_at := now(); return new;
end $$;
create or replace function private.after_completion() returns trigger language plpgsql security definer set search_path = '' as $$
begin delete from public.member_adventure_wishlist where user_id = new.user_id and experience_id = new.experience_id; return null; end $$;
create or replace function private.photo_limit() returns trigger language plpgsql security definer set search_path = '' as $$
begin if (select count(*) from public.member_adventure_photos where completion_id = new.completion_id) >= 12 then raise exception 'Each memory can hold up to 12 photos.'; end if; return new; end $$;
drop trigger if exists before_completion on public.member_completed_experiences; create trigger before_completion before insert or update on public.member_completed_experiences for each row execute function private.before_completion();
drop trigger if exists after_completion on public.member_completed_experiences; create trigger after_completion after insert on public.member_completed_experiences for each row execute function private.after_completion();
drop trigger if exists photo_limit on public.member_adventure_photos; create trigger photo_limit before insert on public.member_adventure_photos for each row execute function private.photo_limit();
do $$ declare t text; begin
  foreach t in array array['adventure_categories','adventure_experiences','member_completed_experiences'] loop execute format('drop trigger if exists touch on public.%I; create trigger touch before update on public.%I for each row execute function private.touch()', t, t); end loop;
  foreach t in array array['adventure_categories','adventure_experiences','adventure_downloads'] loop execute format('drop trigger if exists audit on public.%I; create trigger audit after insert or update or delete on public.%I for each row execute function private.audit()', t, t); end loop;
end $$;

-- Counts only. Staff never see who went where, or what anyone wrote.
create or replace function public.adventure_stats() returns table (experience_id uuid, members bigint, completions bigint, wishes bigint) language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_staff();
  return query select e.id, (select count(distinct c.user_id) from public.member_completed_experiences c where c.experience_id = e.id), (select count(*) from public.member_completed_experiences c where c.experience_id = e.id), (select count(*) from public.member_adventure_wishlist w where w.experience_id = e.id) from public.adventure_experiences e;
end $$;
create or replace function public.adventure_totals() returns table (passports bigint, completions bigint, photos bigint) language plpgsql stable security definer set search_path = '' as $$
begin perform private.require_staff(); return query select (select count(*) from public.member_adventure_passports), (select count(*) from public.member_completed_experiences), (select count(*) from public.member_adventure_photos); end $$;
create or replace function private.did_adventure(p uuid) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.member_completed_experiences where user_id = auth.uid() and experience_id = p) $$;
create or replace function private.did_adventure_in(p uuid) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.member_completed_experiences c join public.adventure_experiences e on e.id = c.experience_id where c.user_id = auth.uid() and e.category_id = p) $$;

-- Privileges, then row level security on every table.
revoke all on public.adventure_categories, public.adventure_experiences, public.adventure_downloads, public.member_adventure_passports, public.member_adventure_wishlist, public.member_completed_experiences, public.member_adventure_photos from anon, authenticated;
grant all on public.adventure_categories, public.adventure_experiences, public.adventure_downloads, public.member_adventure_passports, public.member_adventure_wishlist, public.member_completed_experiences, public.member_adventure_photos to service_role;
grant select on public.adventure_categories, public.adventure_experiences to anon, authenticated;
grant select on public.adventure_downloads, public.member_adventure_passports, public.member_adventure_wishlist, public.member_completed_experiences, public.member_adventure_photos to authenticated;
grant insert, update, delete on public.adventure_categories, public.adventure_experiences, public.adventure_downloads, public.member_adventure_wishlist, public.member_completed_experiences to authenticated;
grant insert, delete on public.member_adventure_photos to authenticated;
revoke all on function public.open_passport(), public.adventure_stats(), public.adventure_totals(), private.did_adventure(uuid), private.did_adventure_in(uuid), private.before_completion(), private.after_completion(), private.photo_limit() from public, anon, authenticated;
grant execute on function public.open_passport(), public.adventure_stats(), public.adventure_totals() to authenticated;
grant execute on function private.did_adventure(uuid), private.did_adventure_in(uuid) to anon, authenticated;
do $$ declare t text; p record; begin
  foreach t in array array['adventure_categories','adventure_experiences','adventure_downloads','member_adventure_passports','member_adventure_wishlist','member_completed_experiences','member_adventure_photos'] loop
    execute format('alter table public.%I enable row level security', t);
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop execute format('drop policy %I on public.%I', p.policyname, t); end loop;
  end loop; end $$;
create policy read_open on public.adventure_categories for select to anon, authenticated using (status = 'published' or (select private.is_admin()) or private.did_adventure_in(id));
create policy read_open on public.adventure_experiences for select to anon, authenticated using (status = 'published' or (select private.is_admin()) or private.did_adventure(id));
create policy read_open on public.adventure_downloads for select to authenticated using (status = 'published' or (select private.is_admin()));
create policy admin_all on public.adventure_categories for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy admin_all on public.adventure_experiences for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy admin_all on public.adventure_downloads for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy own_read on public.member_adventure_passports for select to authenticated using (user_id = (select auth.uid()));
create policy own_read on public.member_adventure_wishlist for select to authenticated using (user_id = (select auth.uid()));
create policy own_insert on public.member_adventure_wishlist for insert to authenticated with check (user_id = (select auth.uid()) and (select private.is_active_member()) and exists (select 1 from public.adventure_experiences e where e.id = experience_id and e.status = 'published'));
create policy own_update on public.member_adventure_wishlist for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_delete on public.member_adventure_wishlist for delete to authenticated using (user_id = (select auth.uid()));
create policy own_read on public.member_completed_experiences for select to authenticated using (user_id = (select auth.uid()));
create policy own_insert on public.member_completed_experiences for insert to authenticated with check (user_id = (select auth.uid()) and (select private.is_active_member()) and exists (select 1 from public.adventure_experiences e where e.id = experience_id and e.status = 'published'));
create policy own_update on public.member_completed_experiences for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_delete on public.member_completed_experiences for delete to authenticated using (user_id = (select auth.uid()));
create policy own_read on public.member_adventure_photos for select to authenticated using (user_id = (select auth.uid()));
create policy own_insert on public.member_adventure_photos for insert to authenticated with check (user_id = (select auth.uid()) and (select private.is_active_member()) and path like (select auth.uid())::text || '/%' and exists (select 1 from public.member_completed_experiences c where c.id = completion_id and c.user_id = (select auth.uid())));
create policy own_delete on public.member_adventure_photos for delete to authenticated using (user_id = (select auth.uid()));
notify pgrst, 'reload schema';
select 'The Adventure Passport is ready. Next: Admin portal, Adventure Passport, Add the experiences.' as done;
