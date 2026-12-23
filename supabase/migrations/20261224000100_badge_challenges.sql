-- Badge challenges: "Earn 25 badges", "Earn 10 exploration badges", and so on.
-- A challenge is a badge with a goal, so it shares everything a badge has: guidebook, worksheets, booklet, review, certificate, forum, and patch.
-- Safe to run more than once. It only adds; existing badges, progress, and awards keep working as before.
alter table public.badges
  add column if not exists is_challenge boolean not null default false,
  add column if not exists position int not null default 0,
  add column if not exists goal_type text not null default 'badges', -- count badges, or count different categories
  add column if not exists goal_count int,
  add column if not exists goal_categories uuid[] not null default '{}', -- badges from these categories count...
  add column if not exists goal_badges uuid[] not null default '{}',     -- ...and so do these. When both are empty, every badge counts.
  add column if not exists goal_skip uuid[] not null default '{}';       -- never counted
alter table public.badges drop constraint if exists badges_goal_check;
alter table public.badges add constraint badges_goal_check check (goal_type in ('badges','categories') and (not is_challenge or coalesce(goal_count, 0) > 0));
alter table public.earned_badges add column if not exists is_challenge boolean not null default false;

-- Challenges live in a category of their own, so they never count toward a real one. The app knows it by this id.
insert into public.categories(id, slug, name, description, color, position) values ('c4a11e49-0000-4000-8000-000000000001', 'wildflower-challenges', 'Wildflower Challenges', 'Bigger goals, reached one badge at a time.', '#6d3a75', 100) on conflict do nothing;

create or replace function private.challenge_before() returns trigger language plpgsql security definer set search_path = '' as $$
begin new.category_id := 'c4a11e49-0000-4000-8000-000000000001'; new.also_in := '{}'; return new; end $$;
drop trigger if exists challenge_before on public.badges;
create trigger challenge_before before insert or update on public.badges for each row when (new.is_challenge) execute function private.challenge_before();
create or replace function private.earned_before() returns trigger language plpgsql security definer set search_path = '' as $$
begin new.is_challenge := coalesce((select is_challenge from public.badges where id = new.badge_id), false); return new; end $$;
drop trigger if exists earned_before on public.earned_badges;
create trigger earned_before before insert on public.earned_badges for each row execute function private.earned_before();

-- Does badge b count toward challenge c?
create or replace function private.goal_counts(c public.badges, b public.badges) returns boolean language sql immutable set search_path = '' as $$
  select not b.is_challenge and not b.id = any(c.goal_skip)
    and ((cardinality(c.goal_categories) = 0 and cardinality(c.goal_badges) = 0) or b.category_id = any(c.goal_categories) or b.also_in && c.goal_categories or b.id = any(c.goal_badges)) $$;
create or replace function private.goal_have(p_user uuid, c public.badges) returns int language sql stable security definer set search_path = '' as $$
  select (case c.goal_type when 'categories' then count(distinct b.category_id) else count(*) end)::int
  from public.earned_badges e join public.badges b on b.id = e.badge_id where e.user_id = p_user and private.goal_counts(c, b) $$;

-- The signed-in member's own progress on every challenge.
create or replace function public.challenge_progress() returns table(badge_id uuid, have int, goal int) language sql stable security definer set search_path = '' as $$
  select c.id, private.goal_have((select auth.uid()), c), c.goal_count from public.badges c where c.is_challenge and (select auth.uid()) is not null $$;
-- The published badges that count toward one challenge. Runs with the reader's own permissions.
create or replace function public.challenge_badges(p_challenge uuid) returns table(id uuid, slug text, name text, art_path text, category text) language sql stable set search_path = '' as $$
  select b.id, b.slug, b.name, b.art_path, k.name from public.badges c join public.badges b on private.goal_counts(c, b) join public.categories k on k.id = b.category_id
  where c.id = p_challenge and c.is_challenge and b.status = 'published' order by k.position, b.name $$;
-- For reviewers: the earned badges behind a member's submission.
create or replace function public.challenge_evidence(p_challenge uuid, p_user uuid) returns table(name text, category text, earned_at timestamptz) language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_staff();
  return query select e.badge_name, k.name, e.earned_at from public.badges c join public.earned_badges e on e.user_id = p_user join public.badges b on b.id = e.badge_id and private.goal_counts(c, b) join public.categories k on k.id = b.category_id
    where c.id = p_challenge and c.is_challenge order by e.earned_at;
end $$;
revoke all on function private.challenge_before(), private.earned_before(), private.goal_counts(public.badges, public.badges), private.goal_have(uuid, public.badges), public.challenge_progress(), public.challenge_badges(uuid), public.challenge_evidence(uuid, uuid) from public, anon, authenticated;
grant execute on all functions in schema public, private to service_role;
grant execute on function private.goal_counts(public.badges, public.badges), public.challenge_badges(uuid) to anon, authenticated;
grant execute on function public.challenge_progress(), public.challenge_evidence(uuid, uuid) to authenticated;

-- The goal is checked here, when a member sends the challenge in. Everything else about sending a badge in is unchanged.
create or replace function private.goal_guard() returns trigger language plpgsql security definer set search_path = '' as $$
declare c public.badges; n int;
begin
  select * into c from public.badges where id = new.badge_id; if not c.is_challenge then return new; end if;
  n := private.goal_have(new.user_id, c);
  if n < c.goal_count then raise exception 'You have % of the % % this challenge needs. Keep going!', n, c.goal_count, case c.goal_type when 'categories' then 'categories' else 'badges' end; end if;
  return new;
end $$;
revoke all on function private.goal_guard() from public, anon, authenticated;
drop trigger if exists goal_guard on public.badge_submissions;
create trigger goal_guard before insert on public.badge_submissions for each row execute function private.goal_guard();

-- Finished challenges are not counted a second time toward the club levels, and they have their own page instead of a place in "You might like".
create or replace function private.rule_met(p_user uuid, r public.award_rules) returns boolean language sql stable security definer set search_path = '' as $$
  select case r.rule_type
    when 'badge_count' then (select count(*) from public.earned_badges where user_id = p_user and not is_challenge) >= r.threshold
    when 'category_count' then (select count(*) from public.earned_badges e join public.badges b on b.id = e.badge_id where e.user_id = p_user and (b.category_id = r.category_id or r.category_id = any(b.also_in))) >= r.threshold
    when 'category_complete' then exists (select 1 from public.badges where category_id = r.category_id and status = 'published')
      and not exists (select 1 from public.badges b where b.category_id = r.category_id and b.status = 'published' and not exists (select 1 from public.earned_badges e where e.user_id = p_user and e.badge_id = b.id))
    when 'specific_badges' then (select count(*) from public.earned_badges where user_id = p_user and badge_id = any(r.badge_ids)) >= coalesce(r.threshold, cardinality(r.badge_ids))
    when 'challenge_complete' then exists (select 1 from public.challenge_participation where user_id = p_user and challenge_id = r.challenge_id and completed_at is not null)
    else false end $$;
create or replace function public.recommended_badges(p_limit int default 6) returns setof public.badges language sql stable security definer set search_path = '' as $$
  select b.* from public.badges b left join public.profiles p on p.id = (select auth.uid())
  where b.status = 'published' and not b.is_challenge and not exists (select 1 from public.badge_progress g where g.user_id = (select auth.uid()) and g.badge_id = b.id)
  order by (select count(*) from unnest(b.interests) i where i = any(p.interests)) * 3
    + (select count(*) from public.earned_badges e join public.badges eb on eb.id = e.badge_id where e.user_id = (select auth.uid()) and eb.category_id = b.category_id)
    + (b.is_featured)::int + (b.difficulty = 'beginner')::int desc, b.earned_count desc, md5(b.id::text || current_date::text) limit least(p_limit, 24) $$;
-- Same as before, except that "The Collector" reads "You earned the Collector badge", not "the The Collector".
create or replace function private.award_badge(p_user uuid, p_badge uuid, p_method public.verification_method, p_submission uuid, p_by uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare b public.badges; eid uuid;
begin
  select * into b from public.badges where id = p_badge;
  insert into public.earned_badges(user_id, badge_id, badge_name, method, submission_id, awarded_by, requirements_snapshot)
    values (p_user, p_badge, b.name, p_method, p_submission, p_by, coalesce((select jsonb_agg(title order by position) from public.badge_requirements where badge_id = p_badge), '[]'))
    on conflict (user_id, badge_id) do nothing returning id into eid;
  insert into public.badge_progress(user_id, badge_id, status, completed_at) values (p_user, p_badge, 'completed', now()) on conflict (user_id, badge_id) do update set status = 'completed', completed_at = coalesce(public.badge_progress.completed_at, now());
  if eid is null then return null; end if;
  update public.badges set earned_count = earned_count + 1 where id = p_badge;
  perform private.issue_certificate(p_user, 'badge', b.name, coalesce(nullif(b.final_accomplishment, ''), b.mission), coalesce(b.print_art_path, b.art_path), eid, null);
  perform private.notify(p_user, case when p_method in ('review','instructor') then 'badge_approved' else 'badge_completed' end, 'You earned the ' || regexp_replace(b.name, '^The ', '') || ' badge!', 'Your patch and certificate are in your collection.', '/collection', jsonb_build_object('badge', regexp_replace(b.name, '^The ', '')));
  perform private.evaluate_awards(p_user);
  return eid;
end $$;
create or replace function private.badge_after() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.badge_guides(badge_id, title, subtitle) values (new.id, new.name || ' Badge Guide', 'Explore. Learn. Create. Belong.') on conflict (badge_id) do nothing;
  if new.status = 'published' then -- one forum per badge, enforced by forums.badge_id unique
    insert into public.forums(category_id, badge_id, slug, name, description)
      select fc.id, new.id, new.slug, new.name || ' Forum', 'Share progress, ask questions, and swap ideas about the ' || regexp_replace(new.name, '^The ', '') || ' badge.' from public.forum_categories fc where fc.slug = 'badge-forums'
      on conflict (badge_id) do nothing;
  end if;
  return null;
end $$;
