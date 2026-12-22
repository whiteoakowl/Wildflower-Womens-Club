-- Helpers used by RLS policies ------------------------------------------------
create function private.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role = 'admin') $$;
create function private.is_staff() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role in ('admin','moderator')) $$;
create function private.is_active_member() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and deleted_at is null and (suspended_until is null or suspended_until < now())) $$;
create function private.user_has_feature(p_user uuid, p_feature text) returns boolean language sql stable security definer set search_path = '' as $$
  select p_user is not null and (
    exists (select 1 from public.user_roles where user_id = p_user)
    or exists (select 1 from public.membership_plans where billing_interval = 'free' and is_active and p_feature = any(features))
    or exists (select 1 from public.subscriptions s join public.membership_plans p on p.id = s.plan_id where s.user_id = p_user and s.status in ('active','trialing','past_due') and p_feature = any(p.features))) $$;
create function private.has_feature(p_feature text) returns boolean language sql stable security definer set search_path = '' as $$
  select private.user_has_feature((select auth.uid()), p_feature) $$;
create function private.is_blocked_pair(p_other uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocked_users where (blocker_id = (select auth.uid()) and blocked_id = p_other) or (blocker_id = p_other and blocked_id = (select auth.uid()))) $$;
create function private.can_view_badges_of(p_owner uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = p_owner and deleted_at is null and show_badges
    and (visibility = 'public' or (visibility = 'members' and (select auth.uid()) is not null))) $$;
create function private.owns_event(p_event uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.events where id = p_event and organizer_id = (select auth.uid())) $$;
create function private.is_attending(p_event uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.event_rsvps where event_id = p_event and user_id = (select auth.uid()) and status = 'going') $$;
create function private.is_approved_organizer() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.event_organizers where user_id = (select auth.uid()) and status = 'approved') $$;
create function private.has_plan(p_plan uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.subscriptions where plan_id = p_plan and user_id = (select auth.uid())) $$;
-- Staff may open files a member sent for review, never the photos in a private journal.
create function private.is_review_file(p_name text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.progress_files where file_path = p_name) or exists (select 1 from public.custom_badge_proposals where artwork_path = p_name) $$;
create function private.require_member() returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Please sign in to continue.' using errcode = '42501'; end if;
  if not private.is_active_member() then raise exception 'Your account cannot do this right now. Please contact support.' using errcode = '42501'; end if;
  return (select auth.uid());
end $$;
create function private.require_staff() returns uuid language plpgsql stable security definer set search_path = '' as $$
begin if not private.is_staff() then raise exception 'Staff access required.' using errcode = '42501'; end if; return (select auth.uid()); end $$;
create function private.require_admin() returns uuid language plpgsql stable security definer set search_path = '' as $$
begin if not private.is_admin() then raise exception 'Administrator access required.' using errcode = '42501'; end if; return (select auth.uid()); end $$;
create function private.rate_limit(p_bucket text, p_max int, p_window interval) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_bucket, 0));
  delete from private.rate_events where bucket = p_bucket and created_at < now() - p_window;
  if (select count(*) from private.rate_events where bucket = p_bucket) >= p_max then raise exception 'You are doing that a little too quickly. Please try again later.'; end if;
  insert into private.rate_events(bucket) values (p_bucket);
end $$;
create function public.check_rate_limit(p_bucket text, p_max int, p_seconds int) returns void language sql security definer set search_path = '' as $$
  select private.rate_limit(p_bucket, p_max, make_interval(secs => p_seconds)) $$;

create function private.touch() returns trigger language plpgsql set search_path = '' as $$ begin new.updated_at = now(); return new; end $$;
do $$ declare t text; begin
  for t in select c.table_name from information_schema.columns c join information_schema.tables b using (table_schema, table_name) where c.table_schema = 'public' and c.column_name = 'updated_at' and b.table_type = 'BASE TABLE' loop
    execute format('create trigger touch before update on public.%I for each row execute function private.touch()', t);
  end loop; end $$;

-- Notifications ----------------------------------------------------------------
create function private.notify(p_user uuid, p_kind text, p_title text, p_body text default null, p_link text default null, p_vars jsonb default '{}') returns void language plpgsql security definer set search_path = '' as $$
declare pref jsonb; tpl record;
begin
  if p_user is null then return; end if;
  select notify -> p_kind into pref from public.user_preferences where user_id = p_user;
  select * into tpl from public.email_templates where key = p_kind and sent_by = 'app';
  if coalesce((pref ->> 'app')::boolean, true) or not coalesce(tpl.is_optional, true) then
    insert into public.notifications(user_id, kind, title, body, link) values (p_user, p_kind, p_title, p_body, p_link);
  end if;
  if tpl.key is not null and tpl.is_enabled and (not tpl.is_optional or coalesce((pref ->> 'email')::boolean, true)) then
    insert into public.email_outbox(user_id, template_key, vars) values (p_user, p_kind, p_vars || jsonb_build_object('title', p_title, 'body', coalesce(p_body, ''), 'link', coalesce(p_link, '/dashboard')));
  end if;
end $$;

-- Accounts ----------------------------------------------------------------------
create function private.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare nm text := left(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 60);
begin
  if char_length(nm) < 2 then nm := 'Wildflower Member'; end if;
  insert into public.profiles(id, display_name, adult_confirmed_at) values (new.id, nm, case when new.raw_user_meta_data ->> 'adult_confirmed' = 'true' then now() end);
  insert into public.user_preferences(user_id) values (new.id);
  insert into public.journals(user_id, title) values (new.id, 'My Wildflower Journal');
  if new.email_confirmed_at is not null then perform private.notify(new.id, 'welcome', 'Welcome to Wildflower Women''s Club', 'Your badge book is open to the first page. Pick any badge that interests you.', '/badges', jsonb_build_object('name', nm)); end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.handle_new_user();
create function private.handle_user_confirmed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(new.id, 'welcome', 'Welcome to Wildflower Women''s Club', 'Your badge book is open to the first page. Pick any badge that interests you.', '/badges', jsonb_build_object('name', (select display_name from public.profiles where id = new.id)));
  return new;
end $$;
create trigger on_auth_user_confirmed after update of email_confirmed_at on auth.users for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null) execute function private.handle_user_confirmed();

create function public.set_member_suspension(p_user uuid, p_until timestamptz, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_staff();
begin
  if exists (select 1 from public.user_roles where user_id = p_user) and not private.is_admin() then raise exception 'Only an administrator can suspend staff.'; end if;
  if p_user = me then raise exception 'You cannot suspend yourself.'; end if;
  update public.profiles set suspended_until = p_until, suspended_reason = p_reason where id = p_user;
  insert into public.audit_logs(actor_id, action, entity, entity_id, changes) values (me, case when p_until is null then 'unsuspend' else 'suspend' end, 'profiles', p_user::text, jsonb_build_object('until', p_until, 'reason', p_reason));
end $$;
create function public.set_member_role(p_user uuid, p_role public.app_role, p_grant boolean) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_admin();
begin
  if p_grant then insert into public.user_roles(user_id, role, granted_by) values (p_user, p_role, me) on conflict do nothing;
  else
    if p_role = 'admin' and (select count(*) from public.user_roles where role = 'admin') <= 1 then raise exception 'The club needs at least one administrator.'; end if;
    delete from public.user_roles where user_id = p_user and role = p_role;
  end if;
end $$;

-- Email addresses live in auth.users, which the API cannot read. Administrators look them up one at a time.
create function public.admin_find_member(p_email text) returns uuid language plpgsql stable security definer set search_path = '' as $$
begin perform private.require_admin(); return (select id from auth.users where lower(email) = lower(trim(p_email)) limit 1); end $$;
create function public.admin_member_email(p_user uuid) returns text language plpgsql stable security definer set search_path = '' as $$
begin perform private.require_admin(); return (select email from auth.users where id = p_user); end $$;

-- What members may see of each other. Runs as owner and applies each member's privacy choices.
create view public.member_directory with (security_barrier = true) as
  select p.id, p.display_name, p.avatar_path, p.visibility, p.created_at as member_since,
    case when v.full_view then p.bio end as bio, case when v.full_view then p.interests end as interests,
    case when v.full_view and p.show_location then p.state_code end as state_code, case when v.full_view and p.show_location then p.city end as city,
    v.full_view as profile_visible
  from public.profiles p cross join lateral (select (p.visibility = 'public' or (p.visibility = 'members' and (select auth.uid()) is not null) or p.id = (select auth.uid())) as full_view) v
  where p.deleted_at is null and ((select auth.uid()) is not null or p.visibility = 'public');

-- Badge lifecycle ----------------------------------------------------------------
create function private.badge_before() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.search := setweight(to_tsvector('english', new.name), 'A') || setweight(to_tsvector('english', array_to_string(new.interests || new.skills, ' ')), 'B')
    || setweight(to_tsvector('english', new.description || ' ' || new.mission || ' ' || array_to_string(new.materials, ' ')), 'C');
  if new.status = 'published' and new.published_at is null then new.published_at := now(); end if;
  return new;
end $$;
create trigger badge_before before insert or update on public.badges for each row execute function private.badge_before();
create function private.badge_after() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.badge_guides(badge_id, title, subtitle) values (new.id, new.name || ' Badge Guide', 'Explore. Learn. Create. Belong.') on conflict (badge_id) do nothing;
  if new.status = 'published' then -- one forum per badge, enforced by forums.badge_id unique
    insert into public.forums(category_id, badge_id, slug, name, description)
      select fc.id, new.id, new.slug, new.name || ' Forum', 'Share progress, ask questions, and swap ideas about the ' || new.name || ' badge.' from public.forum_categories fc where fc.slug = 'badge-forums'
      on conflict (badge_id) do nothing;
  end if;
  return null;
end $$;
create trigger badge_after after insert or update of status on public.badges for each row execute function private.badge_after();

create function private.guard_achievement() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if pg_trigger_depth() > 1 then return old; end if; -- cascade from account deletion only
    raise exception 'Achievement records are permanent.';
  end if;
  if (new.user_id, new.earned_at) is distinct from (old.user_id, old.earned_at) and new.user_id is not null then raise exception 'Achievement records are permanent.'; end if;
  return new;
end $$;
create trigger guard before update or delete on public.earned_badges for each row execute function private.guard_achievement();
create function private.guard_certificate() returns trigger language plpgsql set search_path = '' as $$
begin if pg_trigger_depth() > 1 then return coalesce(new, old); end if; raise exception 'Certificates are permanent records.'; end $$;
create trigger guard before update or delete on public.certificates for each row execute function private.guard_certificate();

create function private.issue_certificate(p_user uuid, p_kind text, p_title text, p_description text, p_art text, p_badge uuid, p_award uuid) returns void language sql security definer set search_path = '' as $$
  insert into public.certificates(certificate_number, user_id, kind, title, recipient_name, description, art_path, earned_badge_id, earned_award_id)
  select 'WWC-' || to_char(now(), 'YYYY') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)), p_user, p_kind, p_title, coalesce(nullif(certificate_name, ''), display_name), p_description, p_art, p_badge, p_award
  from public.profiles where id = p_user on conflict do nothing $$;

create function private.rule_met(p_user uuid, r public.award_rules) returns boolean language sql stable security definer set search_path = '' as $$
  select case r.rule_type
    when 'badge_count' then (select count(*) from public.earned_badges where user_id = p_user) >= r.threshold
    when 'category_count' then (select count(*) from public.earned_badges e join public.badges b on b.id = e.badge_id where e.user_id = p_user and (b.category_id = r.category_id or r.category_id = any(b.also_in))) >= r.threshold
    when 'category_complete' then exists (select 1 from public.badges where category_id = r.category_id and status = 'published')
      and not exists (select 1 from public.badges b where b.category_id = r.category_id and b.status = 'published' and not exists (select 1 from public.earned_badges e where e.user_id = p_user and e.badge_id = b.id))
    when 'specific_badges' then (select count(*) from public.earned_badges where user_id = p_user and badge_id = any(r.badge_ids)) >= coalesce(r.threshold, cardinality(r.badge_ids))
    when 'challenge_complete' then exists (select 1 from public.challenge_participation where user_id = p_user and challenge_id = r.challenge_id and completed_at is not null)
    else false end $$;

create function private.issue_award(p_user uuid, p_award uuid, p_by uuid, p_note text default null) returns void language plpgsql security definer set search_path = '' as $$
declare a public.awards; eid uuid;
begin
  select * into a from public.awards where id = p_award;
  insert into public.earned_awards(user_id, award_id, award_name, status, issued_by, note) values (p_user, a.id, a.name, 'issued', p_by, p_note)
    on conflict (user_id, award_id) do update set status = 'issued', issued_by = excluded.issued_by, earned_at = now(), note = coalesce(excluded.note, public.earned_awards.note) where public.earned_awards.status <> 'issued' returning id into eid;
  if eid is null then return; end if;
  perform private.issue_certificate(p_user, case a.kind when 'level' then 'milestone' else a.kind end, a.name, a.description, coalesce(a.print_art_path, a.art_path), null, eid);
  perform private.notify(p_user, 'award_earned', 'New award: ' || a.name, a.description, '/collection', jsonb_build_object('award', a.name));
end $$;
create function private.evaluate_awards(p_user uuid) returns void language plpgsql security definer set search_path = '' as $$
declare a record;
begin
  for a in select w.* from public.awards w where w.status = 'published' and exists (select 1 from public.award_rules where award_id = w.id)
      and not exists (select 1 from public.earned_awards e where e.user_id = p_user and e.award_id = w.id)
      and not exists (select 1 from public.award_rules r where r.award_id = w.id and not private.rule_met(p_user, r)) order by w.position loop
    if a.auto_issue then perform private.issue_award(p_user, a.id, null);
    else insert into public.earned_awards(user_id, award_id, award_name, status) values (p_user, a.id, a.name, 'pending') on conflict do nothing; end if;
  end loop;
end $$;

create function private.award_badge(p_user uuid, p_badge uuid, p_method public.verification_method, p_submission uuid, p_by uuid) returns uuid language plpgsql security definer set search_path = '' as $$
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
  perform private.notify(p_user, case when p_method in ('review','instructor') then 'badge_approved' else 'badge_completed' end, 'You earned the ' || b.name || ' badge!', 'Your patch and certificate are in your collection.', '/collection', jsonb_build_object('badge', b.name));
  perform private.evaluate_awards(p_user);
  return eid;
end $$;

create function public.start_badge(p_badge uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_member(); pid uuid;
begin
  if not exists (select 1 from public.badges where id = p_badge and status = 'published') then raise exception 'This badge is not available yet.'; end if;
  insert into public.badge_progress(user_id, badge_id) values (me, p_badge) on conflict (user_id, badge_id) do nothing returning id into pid;
  if pid is not null then update public.badges set started_count = started_count + 1 where id = p_badge;
  else update public.badge_progress set status = 'active' where user_id = me and badge_id = p_badge and status = 'paused'; select id into pid from public.badge_progress where user_id = me and badge_id = p_badge; end if;
  return pid;
end $$;
create function public.pause_badge(p_badge uuid) returns void language plpgsql security definer set search_path = '' as $$
begin update public.badge_progress set status = 'paused' where user_id = private.require_member() and badge_id = p_badge and status in ('active','needs_revision'); end $$;

create function public.submit_badge(p_badge uuid, p_statement text default null, p_instructor_name text default null, p_instructor_credentials text default null) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_member(); pr public.badge_progress; b public.badges; missing int; sid uuid;
begin
  select * into pr from public.badge_progress where user_id = me and badge_id = p_badge for update;
  if pr.id is null then raise exception 'Start this badge before submitting it.'; end if;
  if pr.status = 'completed' then raise exception 'You have already earned this badge.'; end if;
  if pr.status = 'submitted' then raise exception 'This badge is already waiting for review.'; end if;
  select * into b from public.badges where id = p_badge;
  select count(*) into missing from public.badge_requirements r where r.badge_id = p_badge and not r.is_optional and not exists (select 1 from public.badge_requirement_completions c where c.progress_id = pr.id and c.requirement_id = r.id);
  if missing > 0 then raise exception 'You still have % requirement(s) to check off.', missing; end if;
  if b.verification in ('evidence') and not exists (select 1 from public.progress_files where progress_id = pr.id) then raise exception 'Please add at least one photo or document first.'; end if;
  if b.verification = 'quiz' and not exists (select 1 from public.quiz_attempts where user_id = me and badge_id = p_badge and passed) then raise exception 'Please pass the badge quiz first.'; end if;
  if b.verification = 'instructor' and coalesce(trim(p_instructor_name), '') = '' then raise exception 'Please name the instructor who worked with you.'; end if;
  insert into public.badge_submissions(user_id, badge_id, progress_id, method, statement, instructor_name, instructor_credentials, status, reviewed_at)
    values (me, p_badge, pr.id, b.verification, p_statement, p_instructor_name, p_instructor_credentials, case when b.verification in ('review','instructor') then 'pending' else 'approved' end, case when b.verification not in ('review','instructor') then now() end) returning id into sid;
  if b.verification in ('review','instructor') then update public.badge_progress set status = 'submitted' where id = pr.id; return 'submitted'; end if;
  perform private.award_badge(me, p_badge, b.verification, sid, null);
  return 'earned';
end $$;

create function public.review_submission(p_submission uuid, p_decision text, p_feedback text default null) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_staff(); s public.badge_submissions; nm text; sl text;
begin
  if p_decision not in ('approved','needs_revision','rejected') then raise exception 'Unknown decision.'; end if;
  select * into s from public.badge_submissions where id = p_submission for update;
  if s.id is null or s.status <> 'pending' then raise exception 'This submission has already been reviewed.'; end if;
  if s.user_id = me then raise exception 'Another reviewer needs to review your own submission.'; end if;
  if p_decision <> 'approved' and coalesce(trim(p_feedback), '') = '' then raise exception 'Please leave feedback so the member knows what to do next.'; end if;
  update public.badge_submissions set status = p_decision, feedback = p_feedback, reviewed_by = me, reviewed_at = now() where id = p_submission;
  if p_decision = 'approved' then perform private.award_badge(s.user_id, s.badge_id, s.method, s.id, me);
  else
    select name, slug into nm, sl from public.badges where id = s.badge_id;
    update public.badge_progress set status = 'needs_revision' where id = s.progress_id;
    perform private.notify(s.user_id, 'badge_revision', 'A note on your ' || nm || ' submission', p_feedback, '/badges/' || sl || '/work', jsonb_build_object('badge', nm));
  end if;
  insert into public.audit_logs(actor_id, action, entity, entity_id, changes) values (me, p_decision, 'badge_submissions', p_submission::text, jsonb_build_object('feedback', p_feedback));
end $$;
create function public.admin_award_badge(p_user uuid, p_badge uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_admin();
begin perform private.award_badge(p_user, p_badge, 'review', null, me); insert into public.audit_logs(actor_id, action, entity, entity_id, changes) values (me, 'award_badge', 'profiles', p_user::text, jsonb_build_object('badge_id', p_badge)); end $$;
create function public.admin_decide_award(p_user uuid, p_award uuid, p_issue boolean, p_note text default null) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_admin();
begin
  if p_issue then perform private.issue_award(p_user, p_award, me, p_note); else update public.earned_awards set status = 'declined', note = p_note where user_id = p_user and award_id = p_award and status = 'pending'; end if;
  insert into public.audit_logs(actor_id, action, entity, entity_id, changes) values (me, case when p_issue then 'issue_award' else 'decline_award' end, 'profiles', p_user::text, jsonb_build_object('award_id', p_award));
end $$;
create function public.admin_reevaluate_awards(p_user uuid) returns void language plpgsql security definer set search_path = '' as $$ begin perform private.require_admin(); perform private.evaluate_awards(p_user); end $$;

create function public.get_quiz(p_badge uuid) returns table(id uuid, "position" int, question text, options text[]) language plpgsql stable security definer set search_path = '' as $$
begin perform private.require_member(); return query select q.id, q.position, q.question, q.options from public.badge_quiz_questions q join public.badges b on b.id = q.badge_id where q.badge_id = p_badge and b.status = 'published' order by q.position, q.id; end $$;
create function public.submit_quiz(p_badge uuid, p_answers int[]) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_member(); total int; good int; pct int; ok boolean;
begin
  perform private.rate_limit('quiz:' || me || ':' || p_badge, 6, interval '1 hour');
  select count(*), count(*) filter (where q.correct_index = p_answers[q.rn::int]) into total, good from (select correct_index, row_number() over (order by position, id) rn from public.badge_quiz_questions where badge_id = p_badge) q;
  if total = 0 then raise exception 'This quiz is not ready yet.'; end if;
  pct := round(100.0 * good / total); ok := pct >= (select quiz_pass_percent from public.badges where id = p_badge);
  insert into public.quiz_attempts(user_id, badge_id, score, passed, answers) values (me, p_badge, pct, ok, p_answers);
  return jsonb_build_object('score', pct, 'passed', ok, 'correct', good, 'total', total, 'explanations', case when ok then (select jsonb_agg(explanation order by position, id) from public.badge_quiz_questions where badge_id = p_badge) end);
end $$;
create function public.recommended_badges(p_limit int default 6) returns setof public.badges language sql stable security definer set search_path = '' as $$
  select b.* from public.badges b left join public.profiles p on p.id = (select auth.uid())
  where b.status = 'published' and not exists (select 1 from public.badge_progress g where g.user_id = (select auth.uid()) and g.badge_id = b.id)
  order by (select count(*) from unnest(b.interests) i where i = any(p.interests)) * 3
    + (select count(*) from public.earned_badges e join public.badges eb on eb.id = e.badge_id where e.user_id = (select auth.uid()) and eb.category_id = b.category_id)
    + (b.is_featured)::int + (b.difficulty = 'beginner')::int desc, b.earned_count desc, md5(b.id::text || current_date::text) limit least(p_limit, 24) $$;

-- Challenges
create function public.toggle_challenge_task(p_task uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_member(); ch public.seasonal_challenges; pid uuid; done int; need int; removed int;
begin
  select c.* into ch from public.seasonal_challenges c join public.challenge_tasks t on t.challenge_id = c.id where t.id = p_task and c.status = 'published';
  if ch.id is null then raise exception 'Challenge not found.'; end if;
  if current_date not between ch.starts_on and ch.ends_on then raise exception 'This challenge is not open right now.'; end if;
  insert into public.challenge_participation(challenge_id, user_id) values (ch.id, me) on conflict do nothing;
  select id into pid from public.challenge_participation where challenge_id = ch.id and user_id = me and completed_at is null for update;
  if pid is null then raise exception 'You have already completed this challenge.'; end if;
  delete from public.challenge_task_completions where participation_id = pid and task_id = p_task; get diagnostics removed = row_count;
  if removed = 0 then insert into public.challenge_task_completions(participation_id, task_id, user_id) values (pid, p_task, me); end if;
  select count(*) into done from public.challenge_task_completions where participation_id = pid;
  select coalesce(ch.tasks_required, count(*)) into need from public.challenge_tasks where challenge_id = ch.id;
  if done >= need then
    update public.challenge_participation set completed_at = now() where id = pid;
    if ch.award_id is not null and not exists (select 1 from public.award_rules where award_id = ch.award_id) then perform private.issue_award(me, ch.award_id, null); end if;
    perform private.evaluate_awards(me); return true;
  end if;
  return false;
end $$;

-- Forums --------------------------------------------------------------------------
create function private.forum_guard() returns trigger language plpgsql security definer set search_path = '' as $$
declare me uuid := new.author_id; links int := (length(new.body) - length(replace(lower(new.body), 'http', ''))) / 4; dup boolean;
begin
  if private.is_staff() then return new; end if;
  perform private.rate_limit('forum:' || me, 12, interval '10 minutes');
  if links > 5 or (links > 1 and (select created_at from public.profiles where id = me) > now() - interval '2 days') then raise exception 'That has more links than we allow. Please remove a few and try again.'; end if;
  if tg_table_name = 'forum_posts' then select exists (select 1 from public.forum_posts where author_id = me and body = new.body and created_at > now() - interval '1 day') into dup;
  else select exists (select 1 from public.forum_comments where author_id = me and body = new.body and post_id = new.post_id and created_at > now() - interval '10 minutes') into dup; end if;
  if dup then raise exception 'You have already posted that.'; end if;
  return new;
end $$;
create trigger guard before insert on public.forum_posts for each row execute function private.forum_guard();
create trigger guard before insert on public.forum_comments for each row execute function private.forum_guard();
create function private.post_counts() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then update public.forums set post_count = post_count + 1, last_activity_at = now() where id = new.forum_id;
  elsif old.status = 'visible' and new.status <> 'visible' then update public.forums set post_count = greatest(post_count - 1, 0) where id = new.forum_id;
  elsif old.status <> 'visible' and new.status = 'visible' then update public.forums set post_count = post_count + 1 where id = new.forum_id; end if;
  return null;
end $$;
create trigger counts after insert or update of status on public.forum_posts for each row execute function private.post_counts();
create function private.comment_counts() returns trigger language plpgsql security definer set search_path = '' as $$
declare p record; who text; parent uuid;
begin
  if tg_op = 'UPDATE' then update public.forum_posts set comment_count = greatest(comment_count + case when new.status = 'visible' then 1 else -1 end, 0) where id = new.post_id and (old.status = 'visible') is distinct from (new.status = 'visible'); return null; end if;
  update public.forum_posts set comment_count = comment_count + 1, last_activity_at = now() where id = new.post_id returning * into p;
  update public.forums set last_activity_at = now() where id = p.forum_id;
  select display_name into who from public.profiles where id = new.author_id;
  if p.author_id <> new.author_id then perform private.notify(p.author_id, 'forum_reply', who || ' replied to your post', left(new.body, 160), '/community/post/' || p.id, jsonb_build_object('member', who, 'post', p.title)); end if;
  select author_id into parent from public.forum_comments where id = new.parent_id;
  if parent is not null and parent not in (new.author_id, p.author_id) then perform private.notify(parent, 'forum_reply', who || ' replied to your comment', left(new.body, 160), '/community/post/' || p.id, jsonb_build_object('member', who, 'post', p.title)); end if;
  return null;
end $$;
create trigger counts after insert or update of status on public.forum_comments for each row execute function private.comment_counts();
create function private.reaction_counts() returns trigger language plpgsql security definer set search_path = '' as $$
begin update public.forum_posts set reaction_count = (select count(*) from public.forum_reactions where post_id = coalesce(new.post_id, old.post_id)) where id = coalesce(new.post_id, old.post_id); return null; end $$;
create trigger counts after insert or delete on public.forum_reactions for each row execute function private.reaction_counts();
create function public.moderate_content(p_kind text, p_id uuid, p_action text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_member(); staff boolean := private.is_staff(); owner uuid;
begin
  if p_kind = 'post' then select author_id into owner from public.forum_posts where id = p_id; elsif p_kind = 'comment' then select author_id into owner from public.forum_comments where id = p_id; end if;
  if owner is null then raise exception 'Not found.'; end if;
  if not staff and not (owner = me and p_action = 'delete') then raise exception 'You cannot do that.' using errcode = '42501'; end if;
  if p_kind = 'post' then
    update public.forum_posts set status = case p_action when 'hide' then 'hidden' when 'restore' then 'visible' when 'delete' then 'deleted' else status end,
      is_pinned = case p_action when 'pin' then true when 'unpin' then false else is_pinned end, is_locked = case p_action when 'lock' then true when 'unlock' then false else is_locked end where id = p_id;
  else update public.forum_comments set status = case p_action when 'hide' then 'hidden' when 'restore' then 'visible' when 'delete' then 'deleted' else status end where id = p_id; end if;
  if staff then insert into public.audit_logs(actor_id, action, entity, entity_id) values (me, p_action, 'forum_' || p_kind || 's', p_id::text); end if;
end $$;

-- Events --------------------------------------------------------------------------
create function private.event_before() returns trigger language plpgsql security definer set search_path = '' as $$
declare needs_review boolean := coalesce((select (value ->> 'require_event_review')::boolean from public.site_settings where key = 'community'), true);
begin
  if new.hub_id is null and new.city is not null then select id into new.hub_id from public.city_hubs where state_code = new.state_code and lower(city) = lower(new.city); end if;
  if private.is_staff() or auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then new.status := case when new.status = 'draft' then 'draft' when needs_review then 'pending' else 'published' end;
  elsif new.status is distinct from old.status then
    if new.status = 'published' or new.status = 'pending' then new.status := case when old.status in ('draft','rejected','pending') and needs_review then 'pending' when old.status in ('draft','rejected','pending') then 'published' else old.status end;
    elsif new.status = 'cancelled' and pg_trigger_depth() = 1 and current_setting('app.cancel_event', true) is distinct from 'on' then new.status := old.status;
    elsif new.status = 'rejected' or old.status = 'cancelled' then new.status := old.status; end if;
  end if;
  return new;
end $$;
create trigger event_before before insert or update on public.events for each row execute function private.event_before();
create function private.event_changed() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if new.status = 'published' and (old.starts_at, old.ends_at, old.venue_name, old.city, old.is_online) is distinct from (new.starts_at, new.ends_at, new.venue_name, new.city, new.is_online) then
    for r in select user_id from public.event_rsvps where event_id = new.id and status in ('going','waitlist') loop
      perform private.notify(r.user_id, 'event_changed', 'Details changed: ' || new.title, 'The time or place has been updated. Please check the event page.', '/events/' || new.id, jsonb_build_object('event', new.title)); end loop;
  end if;
  return null;
end $$;
create trigger event_changed after update on public.events for each row execute function private.event_changed();
create function public.rsvp_event(p_event uuid, p_going boolean) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_member(); e public.events; cur text; res text; nxt uuid;
begin
  select * into e from public.events where id = p_event for update;
  if e.id is null or e.status <> 'published' then raise exception 'This event is not open for RSVPs.'; end if;
  if e.starts_at < now() then raise exception 'This event has already started.'; end if;
  select status into cur from public.event_rsvps where event_id = p_event and user_id = me;
  if p_going then
    if not private.has_feature('events_rsvp') then raise exception 'Your membership does not include event RSVPs.'; end if;
    if cur in ('going','waitlist') then return cur; end if;
    res := case when e.capacity is null or e.going_count < e.capacity then 'going' else 'waitlist' end;
    insert into public.event_rsvps(event_id, user_id, status) values (p_event, me, res) on conflict (event_id, user_id) do update set status = excluded.status, created_at = now(), reminded_at = null;
  else
    if cur is null or cur = 'cancelled' then return 'cancelled'; end if;
    update public.event_rsvps set status = 'cancelled' where event_id = p_event and user_id = me; res := 'cancelled';
    if cur = 'going' then
      select user_id into nxt from public.event_rsvps where event_id = p_event and status = 'waitlist' order by created_at limit 1;
      if nxt is not null then update public.event_rsvps set status = 'going' where event_id = p_event and user_id = nxt;
        perform private.notify(nxt, 'event_changed', 'A spot opened up: ' || e.title, 'You have moved from the waitlist to going.', '/events/' || e.id, jsonb_build_object('event', e.title)); end if;
    end if;
  end if;
  update public.events set going_count = (select count(*) from public.event_rsvps where event_id = p_event and status = 'going') where id = p_event;
  return res;
end $$;
create function public.event_roster(p_event uuid) returns table(user_id uuid, display_name text, status text, created_at timestamptz) language plpgsql stable security definer set search_path = '' as $$
begin if not (private.is_staff() or private.owns_event(p_event)) then raise exception 'Only the organizer can see the guest list.' using errcode = '42501'; end if;
  return query select r.user_id, p.display_name, r.status, r.created_at from public.event_rsvps r join public.profiles p on p.id = r.user_id where r.event_id = p_event and r.status <> 'cancelled' order by r.status, r.created_at; end $$;
create function public.message_attendees(p_event uuid, p_message text) returns int language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_member(); r record; n int := 0; t text;
begin
  if not (private.is_staff() or private.owns_event(p_event)) then raise exception 'Only the organizer can message guests.' using errcode = '42501'; end if;
  if char_length(trim(coalesce(p_message, ''))) < 3 or char_length(p_message) > 2000 then raise exception 'Please write a message of up to 2,000 characters.'; end if;
  perform private.rate_limit('evmsg:' || p_event, 5, interval '1 day'); select title into t from public.events where id = p_event;
  for r in select user_id from public.event_rsvps where event_id = p_event and status in ('going','waitlist') loop perform private.notify(r.user_id, 'event_changed', 'A note about ' || t, p_message, '/events/' || p_event, jsonb_build_object('event', t)); n := n + 1; end loop;
  return n;
end $$;
create function public.cancel_event(p_event uuid, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_member(); r record; t text;
begin
  if not (private.is_staff() or private.owns_event(p_event)) then raise exception 'Only the organizer can cancel this event.' using errcode = '42501'; end if;
  perform set_config('app.cancel_event', 'on', true);
  update public.events set status = 'cancelled', cancel_reason = p_reason where id = p_event and status <> 'cancelled' returning title into t;
  perform set_config('app.cancel_event', 'off', true);
  if t is null then return; end if;
  for r in select user_id from public.event_rsvps where event_id = p_event and status in ('going','waitlist') loop perform private.notify(r.user_id, 'event_changed', 'Cancelled: ' || t, p_reason, '/events/' || p_event, jsonb_build_object('event', t)); end loop;
end $$;
create function public.review_event(p_event uuid, p_approve boolean, p_note text default null) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_staff(); e public.events;
begin
  update public.events set status = case when p_approve then 'published' else 'rejected' end, review_note = p_note where id = p_event and status in ('pending','published','rejected') returning * into e;
  if e.id is null then raise exception 'Event not found.'; end if;
  perform private.notify(e.organizer_id, 'event_review', case when p_approve then 'Your event is live: ' else 'Your event needs changes: ' end || e.title, p_note, '/events/organize', jsonb_build_object('event', e.title));
  insert into public.audit_logs(actor_id, action, entity, entity_id, changes) values (me, case when p_approve then 'approve' else 'reject' end, 'events', p_event::text, jsonb_build_object('note', p_note));
end $$;
create function public.review_organizer(p_user uuid, p_status text, p_note text default null) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_staff();
begin
  if p_status not in ('approved','rejected','revoked') then raise exception 'Unknown decision.'; end if;
  update public.event_organizers set status = p_status, review_note = p_note, reviewed_by = me, reviewed_at = now() where user_id = p_user;
  perform private.notify(p_user, 'organizer_review', case p_status when 'approved' then 'You can now host meetups' else 'An update on your organizer application' end, p_note, '/events/organize');
end $$;
create function public.queue_event_reminders() returns int language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in update public.event_rsvps x set reminded_at = now() from public.events e where e.id = x.event_id and x.status = 'going' and x.reminded_at is null and e.status = 'published' and e.starts_at between now() and now() + interval '26 hours'
    returning x.user_id, e.id, e.title, e.starts_at, e.timezone loop
    perform private.notify(r.user_id, 'event_reminder', 'Coming up: ' || r.title, 'Starts ' || to_char(r.starts_at at time zone r.timezone, 'FMDay, FMMonth FMDD at FMHH12:MI AM') || '.', '/events/' || r.id, jsonb_build_object('event', r.title)); n := n + 1; end loop;
  return n;
end $$;

-- Suggestions ---------------------------------------------------------------------
create function public.review_suggestion(p_kind text, p_id uuid, p_decision text, p_feedback text default null) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_admin(); u uuid; nm text;
begin
  if p_decision not in ('approved','rejected','needs_revision') then raise exception 'Unknown decision.'; end if;
  if p_kind = 'request' then update public.badge_requests set status = p_decision, feedback = p_feedback, reviewed_by = me, reviewed_at = now() where id = p_id and status <> 'converted' returning user_id, name into u, nm;
  else update public.custom_badge_proposals set status = p_decision, feedback = p_feedback, reviewed_by = me, reviewed_at = now() where id = p_id and status <> 'converted' returning user_id, title into u, nm; end if;
  if u is null then raise exception 'Not found, or already converted.'; end if;
  perform private.notify(u, 'suggestion_review', 'Your badge idea "' || nm || '" was ' || case p_decision when 'approved' then 'approved' when 'rejected' then 'not accepted' else 'returned with notes' end, p_feedback, '/suggest');
end $$;
create function public.convert_suggestion(p_kind text, p_id uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_admin(); r public.badge_requests; c public.custom_badge_proposals; nm text; sl text; bid uuid; cat uuid; u uuid; gid uuid;
begin
  if p_kind = 'request' then select * into r from public.badge_requests where id = p_id and status <> 'converted'; nm := r.name; cat := r.category_id; u := r.user_id;
  else select * into c from public.custom_badge_proposals where id = p_id and status <> 'converted'; nm := c.title; cat := c.category_id; u := c.user_id; end if;
  if nm is null then raise exception 'Not found, or already converted.'; end if;
  sl := trim(both '-' from regexp_replace(lower(nm), '[^a-z0-9]+', '-', 'g'));
  if exists (select 1 from public.badges where slug = sl) then sl := sl || '-' || substr(p_id::text, 1, 4); end if;
  insert into public.badges(slug, name, category_id, description, mission, difficulty, materials, objectives, created_by)
    values (sl, nm, coalesce(cat, (select id from public.categories order by position limit 1)), coalesce(r.description, c.description, ''), coalesce(c.mission, r.accomplishments, ''), coalesce(r.difficulty, c.difficulty, 'beginner'), coalesce(c.materials, '{}'), coalesce(c.objectives, '{}'), me) returning id into bid;
  insert into public.badge_requirements(badge_id, position, title) select bid, o, t from unnest(coalesce(c.requirements, regexp_split_to_array(coalesce(r.activities, ''), E'\n+'))) with ordinality x(t, o) where trim(t) <> '';
  if c.guide_content is not null then select id into gid from public.badge_guides where badge_id = bid; insert into public.badge_guide_pages(guide_id, position, kind, title, body) values (gid, 1, 'introduction', 'Introduction', c.guide_content); end if;
  if p_kind = 'request' then update public.badge_requests set status = 'converted', badge_id = bid, reviewed_by = me, reviewed_at = now() where id = p_id;
  else update public.custom_badge_proposals set status = 'converted', badge_id = bid, reviewed_by = me, reviewed_at = now() where id = p_id; end if;
  perform private.notify(u, 'suggestion_review', 'Your badge idea "' || nm || '" is becoming an official badge', 'Our team is preparing its guide and artwork.', '/suggest');
  return bid;
end $$;

-- Guides ---------------------------------------------------------------------------
create function public.publish_guide(p_guide uuid, p_publish boolean, p_note text default null) returns int language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_admin(); v int;
begin
  if not p_publish then update public.badge_guides set status = 'draft' where id = p_guide returning version into v; return v; end if;
  if not exists (select 1 from public.badge_guide_pages where guide_id = p_guide) then raise exception 'Add at least one page before publishing.'; end if;
  select coalesce(max(version), 0) + 1 into v from public.guide_versions where guide_id = p_guide;
  update public.badge_guides set status = 'published', published_at = now(), version = v where id = p_guide;
  insert into public.guide_versions(guide_id, version, note, created_by, snapshot) select p_guide, v, p_note, me, coalesce(jsonb_agg(to_jsonb(p) - 'guide_id' - 'created_at' - 'updated_at' order by position), '[]') from public.badge_guide_pages p where guide_id = p_guide;
  return v;
end $$;
create function public.restore_guide_version(p_version uuid) returns void language plpgsql security definer set search_path = '' as $$
declare g public.guide_versions;
begin
  perform private.require_admin(); select * into g from public.guide_versions where id = p_version; if g.id is null then raise exception 'Version not found.'; end if;
  delete from public.badge_guide_pages where guide_id = g.guide_id;
  insert into public.badge_guide_pages(guide_id, position, kind, title, body, items, image_path) select g.guide_id, x.position, x.kind, x.title, x.body, x.items, x.image_path from jsonb_to_recordset(g.snapshot) as x(position int, kind text, title text, body text, items jsonb, image_path text);
end $$;
create function public.reorder_guide_pages(p_guide uuid, p_ids uuid[]) returns void language plpgsql security definer set search_path = '' as $$
begin perform private.require_admin(); update public.badge_guide_pages p set position = o.n from unnest(p_ids) with ordinality o(id, n) where p.id = o.id and p.guide_id = p_guide; end $$;

-- Orders & billing: callable by the service role only --------------------------------
create function public.create_order(p_user uuid, p_email text, p_items jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare oid uuid; i record; v record; b record; sub int := 0; got int;
begin
  if jsonb_array_length(coalesce(p_items, '[]')) not between 1 and 40 then raise exception 'Your cart is empty.'; end if;
  insert into public.orders(user_id, email) values (p_user, p_email) returning id into oid;
  for i in select variant_id, sum(quantity)::int as quantity, (array_agg(customization))[1] as customization from jsonb_to_recordset(p_items) as x(variant_id uuid, quantity int, customization jsonb) group by variant_id order by variant_id loop
    if i.quantity not between 1 and 50 then raise exception 'Please choose a quantity between 1 and 50.'; end if;
    select pv.*, p.name as product_name, p.is_bundle, p.id as pid into v from public.product_variants pv join public.products p on p.id = pv.product_id where pv.id = i.variant_id and pv.is_active and p.status = 'active' and pv.price_cents is not null;
    if v.id is null then raise exception 'An item in your cart is no longer available.'; end if;
    for b in select i.variant_id as vid, i.quantity as q union all select bi.variant_id, bi.quantity * i.quantity from public.bundle_items bi where bi.product_id = v.pid order by 1 loop
      update public.inventory set quantity = quantity - b.q where variant_id = b.vid and track_quantity and quantity >= b.q; get diagnostics got = row_count;
      if got = 0 and exists (select 1 from public.inventory where variant_id = b.vid and track_quantity) then raise exception 'Sorry, % does not have enough stock.', v.product_name; end if;
    end loop;
    insert into public.order_items(order_id, variant_id, product_id, product_name, variant_name, sku, unit_price_cents, quantity, customization) values (oid, v.id, v.pid, v.product_name, v.name, v.sku, v.price_cents, i.quantity, i.customization);
    sub := sub + v.price_cents * i.quantity;
  end loop;
  update public.orders set subtotal_cents = sub, total_cents = sub where id = oid;
  return oid;
end $$;
create function private.restock(p_order uuid) returns void language sql security definer set search_path = '' as $$
  update public.inventory inv set quantity = inv.quantity + x.q from (
    select variant_id, sum(q) q from (select oi.variant_id, oi.quantity q from public.order_items oi where oi.order_id = p_order
      union all select bi.variant_id, bi.quantity * oi.quantity from public.order_items oi join public.bundle_items bi on bi.product_id = oi.product_id where oi.order_id = p_order) s group by variant_id) x
  where inv.variant_id = x.variant_id and inv.track_quantity $$;
create function public.expire_order(p_order uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare n int; begin update public.orders set status = 'expired' where id = p_order and status = 'pending'; get diagnostics n = row_count; if n = 1 then perform private.restock(p_order); end if; return n = 1; end $$;
create function public.mark_order_paid(p_order uuid, p_session text, p_payment_intent text, p_email text, p_subtotal int, p_discount int, p_shipping int, p_tax int, p_total int, p_name text, p_address jsonb, p_receipt text) returns boolean language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  update public.orders set status = 'paid', paid_at = now(), stripe_checkout_session_id = p_session, stripe_payment_intent_id = p_payment_intent, email = coalesce(p_email, email), subtotal_cents = p_subtotal, discount_cents = p_discount, shipping_cents = p_shipping, tax_cents = p_tax, total_cents = p_total, shipping_name = p_name, shipping_address = p_address, receipt_url = p_receipt
    where id = p_order and status in ('pending','expired') returning * into o;
  if o.id is null then return false; end if;
  perform private.notify(o.user_id, 'order_confirmation', 'Order ' || o.order_number || ' confirmed', 'Thank you. We will let you know when it ships.', '/account/orders', jsonb_build_object('order', o.order_number)); return true;
end $$;
create function public.apply_order_refund(p_payment_intent text, p_refunded int) returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  select * into o from public.orders where stripe_payment_intent_id = p_payment_intent for update; if o.id is null or p_refunded <= o.refunded_cents then return; end if;
  update public.orders set refunded_cents = p_refunded, status = case when p_refunded >= total_cents then 'refunded' else 'partially_refunded' end where id = o.id;
  if p_refunded >= o.total_cents and o.status in ('paid','processing') then perform private.restock(o.id); end if;
end $$;
create function public.claim_stripe_event(p_id text, p_type text) returns boolean language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  insert into public.stripe_events(id, type) values (p_id, p_type) on conflict (id) do update set status = 'processing', received_at = now(), error = null
    where public.stripe_events.status = 'failed' or (public.stripe_events.status = 'processing' and public.stripe_events.received_at < now() - interval '5 minutes');
  get diagnostics n = row_count; return n = 1;
end $$;
create function public.sync_subscription(p_user uuid, p_sub text, p_price text, p_status text, p_start timestamptz, p_end timestamptz, p_cancel_at_end boolean, p_canceled_at timestamptz, p_event_at timestamptz) returns void language plpgsql security definer set search_path = '' as $$
declare was text; pl public.membership_plans;
begin
  select status into was from public.subscriptions where stripe_subscription_id = p_sub for update; select * into pl from public.membership_plans where stripe_price_id = p_price;
  insert into public.subscriptions(user_id, plan_id, stripe_subscription_id, status, current_period_start, current_period_end, cancel_at_period_end, canceled_at, last_event_at)
    values (p_user, pl.id, p_sub, p_status, p_start, p_end, p_cancel_at_end, p_canceled_at, p_event_at)
    on conflict (stripe_subscription_id) do update set plan_id = coalesce(excluded.plan_id, public.subscriptions.plan_id), status = excluded.status, current_period_start = excluded.current_period_start, current_period_end = excluded.current_period_end,
      cancel_at_period_end = excluded.cancel_at_period_end, canceled_at = excluded.canceled_at, last_event_at = excluded.last_event_at where public.subscriptions.last_event_at <= excluded.last_event_at;
  if p_status in ('active','trialing') and coalesce(was, 'incomplete') in ('incomplete','incomplete_expired') then
    perform private.notify(p_user, 'membership_confirmed', 'Your membership is active', 'Thank you for joining ' || coalesce(pl.name, 'the club') || '.', '/account/membership', jsonb_build_object('plan', coalesce(pl.name, 'Membership'))); end if;
end $$;
create function public.record_membership_invoice(p_customer text, p_invoice text, p_sub text, p_amount int, p_currency text, p_status text, p_url text, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid; prev text;
begin
  select id into u from public.profiles where stripe_customer_id = p_customer; select status into prev from public.membership_payments where stripe_invoice_id = p_invoice;
  insert into public.membership_payments(user_id, stripe_invoice_id, stripe_subscription_id, amount_cents, currency, status, hosted_invoice_url) values (u, p_invoice, p_sub, p_amount, p_currency, p_status, p_url)
    on conflict (stripe_invoice_id) do update set status = case when public.membership_payments.status = 'paid' then 'paid' else excluded.status end, amount_cents = excluded.amount_cents, hosted_invoice_url = excluded.hosted_invoice_url;
  if p_status = 'failed' and prev is distinct from 'paid' then perform private.notify(u, 'payment_failed', 'We could not process your membership payment', 'Please update your payment method to keep member benefits. Your earned badges are always yours.', '/account/membership');
  elsif p_status = 'paid' and prev is distinct from 'paid' and p_reason = 'subscription_cycle' then perform private.notify(u, 'subscription_renewed', 'Your membership has renewed', 'Thank you for another season with the club.', '/account/membership'); end if;
end $$;
create function private.shipment_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  if new.status in ('shipped','delivered') then
    update public.orders set status = new.status where id = new.order_id and status in ('paid','processing','shipped') and status <> new.status returning * into o;
    if o.id is not null then perform private.notify(o.user_id, 'order_shipped', 'Order ' || o.order_number || case new.status when 'delivered' then ' was delivered' else ' is on its way' end, new.carrier || coalesce(' ' || new.tracking_number, ''), '/account/orders', jsonb_build_object('order', o.order_number, 'carrier', new.carrier, 'tracking', coalesce(new.tracking_number, ''))); end if;
  end if; return null;
end $$;
create trigger shipment_after after insert or update of status on public.shipments for each row execute function private.shipment_after();
create function private.variant_inventory() returns trigger language plpgsql security definer set search_path = '' as $$ begin insert into public.inventory(variant_id) values (new.id) on conflict do nothing; return null; end $$;
create trigger variant_inventory after insert on public.product_variants for each row execute function private.variant_inventory();
create function public.create_patch_products(p_price_cents int, p_quantity int) returns int language plpgsql security definer set search_path = '' as $$
declare b record; pid uuid; vid uuid; n int := 0;
begin
  perform private.require_admin(); if p_price_cents < 50 then raise exception 'Set a price of at least $0.50.'; end if;
  for b in select * from public.badges x where status = 'published' and not exists (select 1 from public.products p where p.badge_id = x.id and p.category = 'patches') loop
    insert into public.products(slug, name, description, category, subcategory, badge_id, images, dimensions) values (b.slug || '-patch', b.name || ' Patch', 'The embroidered ' || b.name || ' patch with a merrowed edge. Collect it whether or not you have earned the badge.', 'patches', 'Badge patches', b.id, array_remove(array[b.art_path], null), '3 in (76 mm) round') returning id into pid;
    insert into public.product_variants(product_id, sku, price_cents) values (pid, 'PATCH-' || b.code, p_price_cents) returning id into vid; update public.inventory set quantity = greatest(p_quantity, 0) where variant_id = vid; n := n + 1;
  end loop; return n;
end $$;

create function public.verify_certificate(p_number text) returns table(certificate_number text, title text, recipient_name text, kind text, issued_at timestamptz) language sql stable security definer set search_path = '' as $$
  select certificate_number, title, recipient_name, kind, issued_at from public.certificates where certificate_number = upper(trim(p_number)) $$;
create function public.claim_emails(p_limit int) returns setof public.email_outbox language sql security definer set search_path = '' as $$
  update public.email_outbox set status = 'sending', attempts = attempts + 1 where id in (select id from public.email_outbox where status = 'queued' or (status = 'failed' and attempts < 4) order by created_at limit p_limit for update skip locked) returning * $$;

-- Audit trail for administrative tables
create function private.audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) else '{}' end; n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) else '{}' end; d jsonb;
begin
  if auth.uid() is null or not private.is_staff() then return null; end if;
  select coalesce(jsonb_object_agg(k, case when tg_op = 'UPDATE' then jsonb_build_array(o -> k, n -> k) else coalesce(n -> k, o -> k) end), '{}') into d from (select distinct k from jsonb_object_keys(o || n) k where k not in ('search','updated_at','started_count','earned_count') and (o -> k) is distinct from (n -> k)) x;
  if tg_op = 'UPDATE' and d = '{}' then return null; end if;
  insert into public.audit_logs(actor_id, action, entity, entity_id, changes) values (auth.uid(), lower(tg_op), tg_table_name, coalesce(n ->> 'id', o ->> 'id', n ->> 'user_id', o ->> 'user_id', n ->> 'key', o ->> 'key'), d); return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['user_roles','badges','badge_requirements','badge_quiz_questions','badge_guides','categories','awards','award_rules','seasonal_challenges','certificate_templates','membership_plans','products','product_variants','inventory','orders','shipments','shipping_rates','site_settings','email_templates','forums','city_hubs','event_organizers','announcements','downloads'] loop
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function private.audit()', t); end loop; end $$;
