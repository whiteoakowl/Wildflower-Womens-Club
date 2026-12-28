-- Repairs from Supabase's own advice. Who can see or change what stays exactly the same. Safe to run more than once.

-- 1. The member list -----------------------------------------------------------------
-- The list used to read the private profiles table with the database owner's rights and leave columns out on the way.
-- Now what a member has chosen to share is kept in its own table with its own access rules, and the list follows those rules.
-- Nothing private is ever copied: a private profile has only its name, picture, and joining date here.
create table if not exists public.member_cards (id uuid primary key references public.profiles(id) on delete cascade, display_name text not null, avatar_path text, visibility text not null, member_since timestamptz not null, bio text, interests text[], state_code char(2) references public.states(code), city text);
create index if not exists member_cards_state_code_fk on public.member_cards(state_code);
create or replace function private.share_profile() returns trigger language plpgsql security definer set search_path = '' as $$
declare open boolean := new.visibility <> 'private';
begin
  if new.deleted_at is not null then delete from public.member_cards where id = new.id; return null; end if;
  insert into public.member_cards as m (id, display_name, avatar_path, visibility, member_since, bio, interests, state_code, city)
    values (new.id, new.display_name, new.avatar_path, new.visibility, new.created_at, case when open then new.bio end, case when open then new.interests end, case when open and new.show_location then new.state_code end, case when open and new.show_location then new.city end)
    on conflict (id) do update set display_name = excluded.display_name, avatar_path = excluded.avatar_path, visibility = excluded.visibility, member_since = excluded.member_since, bio = excluded.bio, interests = excluded.interests, state_code = excluded.state_code, city = excluded.city;
  return null;
end $$;
revoke all on function private.share_profile() from public, anon, authenticated;
drop trigger if exists share_profile on public.profiles;
create trigger share_profile after insert or update of display_name, avatar_path, visibility, created_at, bio, interests, state_code, city, show_location, deleted_at on public.profiles for each row execute function private.share_profile();
insert into public.member_cards(id, display_name, avatar_path, visibility, member_since, bio, interests, state_code, city)
  select id, display_name, avatar_path, visibility, created_at, case when visibility <> 'private' then bio end, case when visibility <> 'private' then interests end, case when visibility <> 'private' and show_location then state_code end, case when visibility <> 'private' and show_location then city end from public.profiles where deleted_at is null on conflict (id) do nothing;
alter table public.member_cards enable row level security;
revoke all on public.member_cards from anon, authenticated; grant select on public.member_cards to anon, authenticated; grant all on public.member_cards to service_role;
drop policy if exists can_select_visitor on public.member_cards; create policy can_select_visitor on public.member_cards for select to anon using (visibility = 'public');
drop policy if exists can_select on public.member_cards; create policy can_select on public.member_cards for select to authenticated using (true);
-- Members still see their own details in full, read from their own profile under its own rule.
create or replace view public.member_directory with (security_invoker = true) as
  select c.id, c.display_name, c.avatar_path, c.visibility, c.member_since,
    case when me.id is null then c.bio else me.bio end as bio, case when me.id is null then c.interests else me.interests end as interests,
    case when me.id is null then c.state_code when me.show_location then me.state_code end as state_code, case when me.id is null then c.city when me.show_location then me.city end as city,
    (c.visibility <> 'private' or me.id is not null) as profile_visible
  from public.member_cards c left join public.profiles me on me.id = c.id and me.id = (select auth.uid());

-- 2. An index for every link between tables ------------------------------------------------
create index if not exists adventure_downloads_category_id_fk on public.adventure_downloads(category_id);
create index if not exists adventure_downloads_experience_id_fk on public.adventure_downloads(experience_id);
create index if not exists award_rules_category_id_fk on public.award_rules(category_id);
create index if not exists award_rules_challenge_id_fk on public.award_rules(challenge_id);
create index if not exists badge_requests_badge_id_fk on public.badge_requests(badge_id);
create index if not exists badge_requests_category_id_fk on public.badge_requests(category_id);
create index if not exists badge_requests_reviewed_by_fk on public.badge_requests(reviewed_by);
create index if not exists badge_submissions_progress_id_fk on public.badge_submissions(progress_id);
create index if not exists badge_submissions_reviewed_by_fk on public.badge_submissions(reviewed_by);
create index if not exists badges_created_by_fk on public.badges(created_by);
create index if not exists blocked_users_blocked_id_fk on public.blocked_users(blocked_id);
create index if not exists bundle_items_variant_id_fk on public.bundle_items(variant_id);
create index if not exists challenge_task_completions_task_id_fk on public.challenge_task_completions(task_id);
create index if not exists challenge_task_completions_user_id_fk on public.challenge_task_completions(user_id);
create index if not exists challenge_tasks_badge_id_fk on public.challenge_tasks(badge_id);
create index if not exists city_hub_followers_user_id_fk on public.city_hub_followers(user_id);
create index if not exists contact_messages_user_id_fk on public.contact_messages(user_id);
create index if not exists custom_badge_proposals_badge_id_fk on public.custom_badge_proposals(badge_id);
create index if not exists custom_badge_proposals_category_id_fk on public.custom_badge_proposals(category_id);
create index if not exists custom_badge_proposals_reviewed_by_fk on public.custom_badge_proposals(reviewed_by);
create index if not exists earned_awards_issued_by_fk on public.earned_awards(issued_by);
create index if not exists earned_badges_awarded_by_fk on public.earned_badges(awarded_by);
create index if not exists earned_badges_submission_id_fk on public.earned_badges(submission_id);
create index if not exists email_outbox_template_key_fk on public.email_outbox(template_key);
create index if not exists email_outbox_user_id_fk on public.email_outbox(user_id);
create index if not exists event_organizers_reviewed_by_fk on public.event_organizers(reviewed_by);
create index if not exists event_organizers_state_code_fk on public.event_organizers(state_code);
create index if not exists event_reports_event_id_fk on public.event_reports(event_id);
create index if not exists event_reports_handled_by_fk on public.event_reports(handled_by);
create index if not exists event_reports_reporter_id_fk on public.event_reports(reporter_id);
create index if not exists event_saves_user_id_fk on public.event_saves(user_id);
create index if not exists forum_reports_comment_id_fk on public.forum_reports(comment_id);
create index if not exists forum_reports_handled_by_fk on public.forum_reports(handled_by);
create index if not exists forum_reports_member_id_fk on public.forum_reports(member_id);
create index if not exists forum_reports_post_id_fk on public.forum_reports(post_id);
create index if not exists forum_reports_reporter_id_fk on public.forum_reports(reporter_id);
create index if not exists guide_versions_created_by_fk on public.guide_versions(created_by);
create index if not exists member_adventure_wishlist_experience_id_fk on public.member_adventure_wishlist(experience_id);
create index if not exists order_items_product_id_fk on public.order_items(product_id);
create index if not exists products_award_id_fk on public.products(award_id);
create index if not exists profiles_state_code_fk on public.profiles(state_code);
create index if not exists quiz_attempts_badge_id_fk on public.quiz_attempts(badge_id);
create index if not exists seasonal_challenges_award_id_fk on public.seasonal_challenges(award_id);
create index if not exists user_roles_granted_by_fk on public.user_roles(granted_by);

-- 3. One access rule per action --------------------------------------------------------------
-- Several rules for one action were already combined with "or" on every read. This writes that same "or" once.
-- adventure_categories
drop policy if exists admin_all on public.adventure_categories; drop policy if exists read_open on public.adventure_categories;
drop policy if exists can_select_visitor on public.adventure_categories; create policy can_select_visitor on public.adventure_categories for select to anon using (((status = 'published'::public.publish_status) OR (select private.is_admin()) OR private.did_adventure_in(id)));
drop policy if exists can_select on public.adventure_categories; create policy can_select on public.adventure_categories for select to authenticated using ((select private.is_admin()) or ((status = 'published'::public.publish_status) OR (select private.is_admin()) OR private.did_adventure_in(id)));
drop policy if exists can_insert on public.adventure_categories; create policy can_insert on public.adventure_categories for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.adventure_categories; create policy can_update on public.adventure_categories for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.adventure_categories; create policy can_delete on public.adventure_categories for delete to authenticated using ((select private.is_admin()));
-- adventure_downloads
drop policy if exists admin_all on public.adventure_downloads; drop policy if exists read_open on public.adventure_downloads;
drop policy if exists can_select on public.adventure_downloads; create policy can_select on public.adventure_downloads for select to authenticated using ((select private.is_admin()) or ((status = 'published'::public.publish_status) OR (select private.is_admin())));
drop policy if exists can_insert on public.adventure_downloads; create policy can_insert on public.adventure_downloads for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.adventure_downloads; create policy can_update on public.adventure_downloads for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.adventure_downloads; create policy can_delete on public.adventure_downloads for delete to authenticated using ((select private.is_admin()));
-- adventure_experiences
drop policy if exists admin_all on public.adventure_experiences; drop policy if exists read_open on public.adventure_experiences;
drop policy if exists can_select_visitor on public.adventure_experiences; create policy can_select_visitor on public.adventure_experiences for select to anon using (((status = 'published'::public.publish_status) OR (select private.is_admin()) OR private.did_adventure(id)));
drop policy if exists can_select on public.adventure_experiences; create policy can_select on public.adventure_experiences for select to authenticated using ((select private.is_admin()) or ((status = 'published'::public.publish_status) OR (select private.is_admin()) OR private.did_adventure(id)));
drop policy if exists can_insert on public.adventure_experiences; create policy can_insert on public.adventure_experiences for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.adventure_experiences; create policy can_update on public.adventure_experiences for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.adventure_experiences; create policy can_delete on public.adventure_experiences for delete to authenticated using ((select private.is_admin()));
-- announcements
drop policy if exists admin_all on public.announcements; drop policy if exists read_live on public.announcements;
drop policy if exists can_select_visitor on public.announcements; create policy can_select_visitor on public.announcements for select to anon using ((is_published AND (starts_at <= now()) AND ((ends_at IS NULL) OR (ends_at > now())) AND ((audience = 'public'::text) OR ((select auth.uid()) IS NOT NULL))));
drop policy if exists can_select on public.announcements; create policy can_select on public.announcements for select to authenticated using ((select private.is_admin()) or (is_published AND (starts_at <= now()) AND ((ends_at IS NULL) OR (ends_at > now())) AND ((audience = 'public'::text) OR ((select auth.uid()) IS NOT NULL))));
drop policy if exists can_insert on public.announcements; create policy can_insert on public.announcements for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.announcements; create policy can_update on public.announcements for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.announcements; create policy can_delete on public.announcements for delete to authenticated using ((select private.is_admin()));
-- award_rules
drop policy if exists admin_all on public.award_rules; drop policy if exists read_published on public.award_rules;
drop policy if exists can_select_visitor on public.award_rules; create policy can_select_visitor on public.award_rules for select to anon using ((EXISTS ( SELECT 1 FROM public.awards a WHERE (a.id = award_rules.award_id))));
drop policy if exists can_select on public.award_rules; create policy can_select on public.award_rules for select to authenticated using ((select private.is_admin()) or (EXISTS ( SELECT 1 FROM public.awards a WHERE (a.id = award_rules.award_id))));
drop policy if exists can_insert on public.award_rules; create policy can_insert on public.award_rules for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.award_rules; create policy can_update on public.award_rules for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.award_rules; create policy can_delete on public.award_rules for delete to authenticated using ((select private.is_admin()));
-- awards
drop policy if exists admin_all on public.awards; drop policy if exists read_published on public.awards;
drop policy if exists can_select_visitor on public.awards; create policy can_select_visitor on public.awards for select to anon using (((status = 'published'::public.publish_status) OR (EXISTS ( SELECT 1 FROM public.earned_awards e WHERE ((e.award_id = awards.id) AND (e.user_id = (select auth.uid())))))));
drop policy if exists can_select on public.awards; create policy can_select on public.awards for select to authenticated using ((select private.is_admin()) or ((status = 'published'::public.publish_status) OR (EXISTS ( SELECT 1 FROM public.earned_awards e WHERE ((e.award_id = awards.id) AND (e.user_id = (select auth.uid())))))));
drop policy if exists can_insert on public.awards; create policy can_insert on public.awards for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.awards; create policy can_update on public.awards for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.awards; create policy can_delete on public.awards for delete to authenticated using ((select private.is_admin()));
-- badge_guide_pages
drop policy if exists admin_all on public.badge_guide_pages; drop policy if exists read_entitled on public.badge_guide_pages;
drop policy if exists can_select_visitor on public.badge_guide_pages; create policy can_select_visitor on public.badge_guide_pages for select to anon using ((EXISTS ( SELECT 1 FROM public.badge_guides g WHERE ((g.id = badge_guide_pages.guide_id) AND (g.status = 'published'::public.publish_status) AND ((g.access_level = 'free'::text) OR ( SELECT private.has_feature('guides'::text) AS has_feature) OR (EXISTS ( SELECT 1 FROM public.earned_badges e WHERE ((e.badge_id = g.badge_id) AND (e.user_id = (select auth.uid()))))))))));
drop policy if exists can_select on public.badge_guide_pages; create policy can_select on public.badge_guide_pages for select to authenticated using ((select private.is_admin()) or (EXISTS ( SELECT 1 FROM public.badge_guides g WHERE ((g.id = badge_guide_pages.guide_id) AND (g.status = 'published'::public.publish_status) AND ((g.access_level = 'free'::text) OR ( SELECT private.has_feature('guides'::text) AS has_feature) OR (EXISTS ( SELECT 1 FROM public.earned_badges e WHERE ((e.badge_id = g.badge_id) AND (e.user_id = (select auth.uid()))))))))));
drop policy if exists can_insert on public.badge_guide_pages; create policy can_insert on public.badge_guide_pages for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.badge_guide_pages; create policy can_update on public.badge_guide_pages for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.badge_guide_pages; create policy can_delete on public.badge_guide_pages for delete to authenticated using ((select private.is_admin()));
-- badge_guides
drop policy if exists admin_all on public.badge_guides; drop policy if exists read_published on public.badge_guides;
drop policy if exists can_select_visitor on public.badge_guides; create policy can_select_visitor on public.badge_guides for select to anon using (((status = 'published'::public.publish_status) AND (EXISTS ( SELECT 1 FROM public.badges b WHERE (b.id = badge_guides.badge_id)))));
drop policy if exists can_select on public.badge_guides; create policy can_select on public.badge_guides for select to authenticated using ((select private.is_admin()) or ((status = 'published'::public.publish_status) AND (EXISTS ( SELECT 1 FROM public.badges b WHERE (b.id = badge_guides.badge_id)))));
drop policy if exists can_insert on public.badge_guides; create policy can_insert on public.badge_guides for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.badge_guides; create policy can_update on public.badge_guides for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.badge_guides; create policy can_delete on public.badge_guides for delete to authenticated using ((select private.is_admin()));
-- badge_progress
drop policy if exists own_read on public.badge_progress; drop policy if exists own_update on public.badge_progress; drop policy if exists staff_read on public.badge_progress;
drop policy if exists can_select on public.badge_progress; create policy can_select on public.badge_progress for select to authenticated using ((user_id = (select auth.uid())) or (select private.is_staff()));
drop policy if exists can_update on public.badge_progress; create policy can_update on public.badge_progress for update to authenticated using ((user_id = (select auth.uid()))) with check ((user_id = (select auth.uid())));
-- badge_requests
drop policy if exists admin_read on public.badge_requests; drop policy if exists own_insert on public.badge_requests; drop policy if exists own_read on public.badge_requests; drop policy if exists own_revise on public.badge_requests;
drop policy if exists can_select on public.badge_requests; create policy can_select on public.badge_requests for select to authenticated using ((select private.is_admin()) or (user_id = (select auth.uid())));
drop policy if exists can_insert on public.badge_requests; create policy can_insert on public.badge_requests for insert to authenticated with check (((user_id = (select auth.uid())) AND (select private.is_active_member())));
drop policy if exists can_update on public.badge_requests; create policy can_update on public.badge_requests for update to authenticated using (((user_id = (select auth.uid())) AND (status = ANY (ARRAY['pending'::text, 'needs_revision'::text])))) with check (((user_id = (select auth.uid())) AND (status = 'pending'::text)));
-- badge_requirement_completions
drop policy if exists own_delete on public.badge_requirement_completions; drop policy if exists own_insert on public.badge_requirement_completions; drop policy if exists own_read on public.badge_requirement_completions; drop policy if exists own_update on public.badge_requirement_completions; drop policy if exists staff_read on public.badge_requirement_completions;
drop policy if exists can_select on public.badge_requirement_completions; create policy can_select on public.badge_requirement_completions for select to authenticated using ((user_id = (select auth.uid())) or (select private.is_staff()));
drop policy if exists can_insert on public.badge_requirement_completions; create policy can_insert on public.badge_requirement_completions for insert to authenticated with check (((user_id = (select auth.uid())) AND (select private.is_active_member()) AND (EXISTS ( SELECT 1 FROM (public.badge_progress p JOIN public.badge_requirements r ON ((r.badge_id = p.badge_id))) WHERE ((p.id = badge_requirement_completions.progress_id) AND (r.id = badge_requirement_completions.requirement_id) AND (p.user_id = (select auth.uid())) AND (p.status = ANY (ARRAY['active'::text, 'needs_revision'::text])))))));
drop policy if exists can_update on public.badge_requirement_completions; create policy can_update on public.badge_requirement_completions for update to authenticated using (((user_id = (select auth.uid())) AND (EXISTS ( SELECT 1 FROM public.badge_progress p WHERE ((p.id = badge_requirement_completions.progress_id) AND (p.status = ANY (ARRAY['active'::text, 'needs_revision'::text]))))))) with check ((user_id = (select auth.uid())));
drop policy if exists can_delete on public.badge_requirement_completions; create policy can_delete on public.badge_requirement_completions for delete to authenticated using (((user_id = (select auth.uid())) AND (EXISTS ( SELECT 1 FROM public.badge_progress p WHERE ((p.id = badge_requirement_completions.progress_id) AND (p.status = ANY (ARRAY['active'::text, 'needs_revision'::text])))))));
-- badge_requirements
drop policy if exists admin_all on public.badge_requirements; drop policy if exists read_published on public.badge_requirements;
drop policy if exists can_select_visitor on public.badge_requirements; create policy can_select_visitor on public.badge_requirements for select to anon using ((EXISTS ( SELECT 1 FROM public.badges b WHERE (b.id = badge_requirements.badge_id))));
drop policy if exists can_select on public.badge_requirements; create policy can_select on public.badge_requirements for select to authenticated using ((select private.is_admin()) or (EXISTS ( SELECT 1 FROM public.badges b WHERE (b.id = badge_requirements.badge_id))));
drop policy if exists can_insert on public.badge_requirements; create policy can_insert on public.badge_requirements for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.badge_requirements; create policy can_update on public.badge_requirements for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.badge_requirements; create policy can_delete on public.badge_requirements for delete to authenticated using ((select private.is_admin()));
-- badge_resources
drop policy if exists admin_all on public.badge_resources; drop policy if exists read_entitled on public.badge_resources;
drop policy if exists can_select on public.badge_resources; create policy can_select on public.badge_resources for select to authenticated using ((select private.is_admin()) or (is_current AND (EXISTS ( SELECT 1 FROM public.badges b WHERE (b.id = badge_resources.badge_id))) AND (( SELECT private.has_feature('guides'::text) AS has_feature) OR (EXISTS ( SELECT 1 FROM public.earned_badges e WHERE ((e.badge_id = badge_resources.badge_id) AND (e.user_id = (select auth.uid()))))))));
drop policy if exists can_insert on public.badge_resources; create policy can_insert on public.badge_resources for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.badge_resources; create policy can_update on public.badge_resources for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.badge_resources; create policy can_delete on public.badge_resources for delete to authenticated using ((select private.is_admin()));
-- badge_submissions
drop policy if exists own_read on public.badge_submissions; drop policy if exists staff_read on public.badge_submissions;
drop policy if exists can_select on public.badge_submissions; create policy can_select on public.badge_submissions for select to authenticated using ((user_id = (select auth.uid())) or (select private.is_staff()));
-- badges
drop policy if exists admin_all on public.badges; drop policy if exists read_published on public.badges;
drop policy if exists can_select_visitor on public.badges; create policy can_select_visitor on public.badges for select to anon using (((status = 'published'::public.publish_status) OR ((status = 'archived'::public.publish_status) AND (EXISTS ( SELECT 1 FROM public.earned_badges e WHERE ((e.badge_id = badges.id) AND (e.user_id = (select auth.uid()))))))));
drop policy if exists can_select on public.badges; create policy can_select on public.badges for select to authenticated using ((select private.is_admin()) or ((status = 'published'::public.publish_status) OR ((status = 'archived'::public.publish_status) AND (EXISTS ( SELECT 1 FROM public.earned_badges e WHERE ((e.badge_id = badges.id) AND (e.user_id = (select auth.uid()))))))));
drop policy if exists can_insert on public.badges; create policy can_insert on public.badges for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.badges; create policy can_update on public.badges for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.badges; create policy can_delete on public.badges for delete to authenticated using ((select private.is_admin()));
-- bundle_items
drop policy if exists admin_all on public.bundle_items; drop policy if exists read_active on public.bundle_items;
drop policy if exists can_select_visitor on public.bundle_items; create policy can_select_visitor on public.bundle_items for select to anon using ((EXISTS ( SELECT 1 FROM public.products p WHERE (p.id = bundle_items.product_id))));
drop policy if exists can_select on public.bundle_items; create policy can_select on public.bundle_items for select to authenticated using ((select private.is_admin()) or (EXISTS ( SELECT 1 FROM public.products p WHERE (p.id = bundle_items.product_id))));
drop policy if exists can_insert on public.bundle_items; create policy can_insert on public.bundle_items for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.bundle_items; create policy can_update on public.bundle_items for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.bundle_items; create policy can_delete on public.bundle_items for delete to authenticated using ((select private.is_admin()));
-- categories
drop policy if exists admin_all on public.categories; drop policy if exists read_active on public.categories;
drop policy if exists can_select_visitor on public.categories; create policy can_select_visitor on public.categories for select to anon using (is_active);
drop policy if exists can_select on public.categories; create policy can_select on public.categories for select to authenticated using ((select private.is_admin()) or is_active);
drop policy if exists can_insert on public.categories; create policy can_insert on public.categories for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.categories; create policy can_update on public.categories for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.categories; create policy can_delete on public.categories for delete to authenticated using ((select private.is_admin()));
-- certificate_templates
drop policy if exists admin_all on public.certificate_templates; drop policy if exists read_all on public.certificate_templates;
drop policy if exists can_select on public.certificate_templates; create policy can_select on public.certificate_templates for select to authenticated using (true);
drop policy if exists can_insert on public.certificate_templates; create policy can_insert on public.certificate_templates for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.certificate_templates; create policy can_update on public.certificate_templates for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.certificate_templates; create policy can_delete on public.certificate_templates for delete to authenticated using ((select private.is_admin()));
-- certificates
drop policy if exists own_read on public.certificates; drop policy if exists staff_read on public.certificates;
drop policy if exists can_select on public.certificates; create policy can_select on public.certificates for select to authenticated using ((user_id = (select auth.uid())) or (select private.is_staff()));
-- challenge_participation
drop policy if exists own_read on public.challenge_participation; drop policy if exists staff_read on public.challenge_participation;
drop policy if exists can_select on public.challenge_participation; create policy can_select on public.challenge_participation for select to authenticated using ((user_id = (select auth.uid())) or (select private.is_staff()));
-- challenge_tasks
drop policy if exists admin_all on public.challenge_tasks; drop policy if exists read_published on public.challenge_tasks;
drop policy if exists can_select_visitor on public.challenge_tasks; create policy can_select_visitor on public.challenge_tasks for select to anon using ((EXISTS ( SELECT 1 FROM public.seasonal_challenges c WHERE (c.id = challenge_tasks.challenge_id))));
drop policy if exists can_select on public.challenge_tasks; create policy can_select on public.challenge_tasks for select to authenticated using ((select private.is_admin()) or (EXISTS ( SELECT 1 FROM public.seasonal_challenges c WHERE (c.id = challenge_tasks.challenge_id))));
drop policy if exists can_insert on public.challenge_tasks; create policy can_insert on public.challenge_tasks for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.challenge_tasks; create policy can_update on public.challenge_tasks for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.challenge_tasks; create policy can_delete on public.challenge_tasks for delete to authenticated using ((select private.is_admin()));
-- city_hubs
drop policy if exists admin_all on public.city_hubs; drop policy if exists read_active on public.city_hubs;
drop policy if exists can_select_visitor on public.city_hubs; create policy can_select_visitor on public.city_hubs for select to anon using (is_active);
drop policy if exists can_select on public.city_hubs; create policy can_select on public.city_hubs for select to authenticated using ((select private.is_admin()) or is_active);
drop policy if exists can_insert on public.city_hubs; create policy can_insert on public.city_hubs for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.city_hubs; create policy can_update on public.city_hubs for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.city_hubs; create policy can_delete on public.city_hubs for delete to authenticated using ((select private.is_admin()));
-- custom_badge_proposals
drop policy if exists admin_read on public.custom_badge_proposals; drop policy if exists own_insert on public.custom_badge_proposals; drop policy if exists own_read on public.custom_badge_proposals; drop policy if exists own_revise on public.custom_badge_proposals;
drop policy if exists can_select on public.custom_badge_proposals; create policy can_select on public.custom_badge_proposals for select to authenticated using ((select private.is_admin()) or (user_id = (select auth.uid())));
drop policy if exists can_insert on public.custom_badge_proposals; create policy can_insert on public.custom_badge_proposals for insert to authenticated with check (((user_id = (select auth.uid())) AND (select private.is_active_member()) AND ( SELECT private.has_feature('submit_proposals'::text) AS has_feature) AND ((artwork_path IS NULL) OR (artwork_path ~~ (((select auth.uid()))::text || '/%'::text)))));
drop policy if exists can_update on public.custom_badge_proposals; create policy can_update on public.custom_badge_proposals for update to authenticated using (((user_id = (select auth.uid())) AND (status = ANY (ARRAY['pending'::text, 'needs_revision'::text])))) with check (((user_id = (select auth.uid())) AND (status = 'pending'::text) AND ((artwork_path IS NULL) OR (artwork_path ~~ (((select auth.uid()))::text || '/%'::text)))));
-- downloads
drop policy if exists admin_all on public.downloads; drop policy if exists read_entitled on public.downloads;
drop policy if exists can_select on public.downloads; create policy can_select on public.downloads for select to authenticated using ((select private.is_admin()) or (is_published AND ((access_level = 'free'::text) OR ( SELECT private.has_feature('guide_downloads'::text) AS has_feature))));
drop policy if exists can_insert on public.downloads; create policy can_insert on public.downloads for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.downloads; create policy can_update on public.downloads for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.downloads; create policy can_delete on public.downloads for delete to authenticated using ((select private.is_admin()));
-- earned_awards
drop policy if exists read_visible on public.earned_awards; drop policy if exists staff_read on public.earned_awards;
drop policy if exists can_select_visitor on public.earned_awards; create policy can_select_visitor on public.earned_awards for select to anon using (((user_id = (select auth.uid())) OR ((status = 'issued'::text) AND private.can_view_badges_of(user_id))));
drop policy if exists can_select on public.earned_awards; create policy can_select on public.earned_awards for select to authenticated using (((user_id = (select auth.uid())) OR ((status = 'issued'::text) AND private.can_view_badges_of(user_id))) or (select private.is_staff()));
-- earned_badges
drop policy if exists read_visible on public.earned_badges; drop policy if exists staff_read on public.earned_badges;
drop policy if exists can_select_visitor on public.earned_badges; create policy can_select_visitor on public.earned_badges for select to anon using (((user_id = (select auth.uid())) OR private.can_view_badges_of(user_id)));
drop policy if exists can_select on public.earned_badges; create policy can_select on public.earned_badges for select to authenticated using (((user_id = (select auth.uid())) OR private.can_view_badges_of(user_id)) or (select private.is_staff()));
-- event_organizers
drop policy if exists own_apply on public.event_organizers; drop policy if exists own_read on public.event_organizers; drop policy if exists staff_read on public.event_organizers;
drop policy if exists can_select on public.event_organizers; create policy can_select on public.event_organizers for select to authenticated using ((user_id = (select auth.uid())) or (select private.is_staff()));
drop policy if exists can_insert on public.event_organizers; create policy can_insert on public.event_organizers for insert to authenticated with check (((user_id = (select auth.uid())) AND agreed_to_guidelines AND (select private.is_active_member())));
-- event_private_details
drop policy if exists organizer_update on public.event_private_details; drop policy if exists organizer_write on public.event_private_details; drop policy if exists read_private on public.event_private_details; drop policy if exists staff_read on public.event_private_details;
drop policy if exists can_select on public.event_private_details; create policy can_select on public.event_private_details for select to authenticated using ((private.is_attending(event_id) OR private.owns_event(event_id)) or (select private.is_staff()));
drop policy if exists can_insert on public.event_private_details; create policy can_insert on public.event_private_details for insert to authenticated with check ((private.owns_event(event_id) OR (select private.is_staff())));
drop policy if exists can_update on public.event_private_details; create policy can_update on public.event_private_details for update to authenticated using ((private.owns_event(event_id) OR (select private.is_staff()))) with check ((private.owns_event(event_id) OR (select private.is_staff())));
-- event_rsvps
drop policy if exists own_read on public.event_rsvps; drop policy if exists staff_read on public.event_rsvps;
drop policy if exists can_select on public.event_rsvps; create policy can_select on public.event_rsvps for select to authenticated using ((user_id = (select auth.uid())) or (select private.is_staff()));
-- events
drop policy if exists organizer_delete_draft on public.events; drop policy if exists organizer_insert on public.events; drop policy if exists organizer_update on public.events; drop policy if exists read_published on public.events; drop policy if exists staff_read on public.events;
drop policy if exists can_select_visitor on public.events; create policy can_select_visitor on public.events for select to anon using (((status = ANY (ARRAY['published'::text, 'cancelled'::text])) OR (organizer_id = (select auth.uid()))));
drop policy if exists can_select on public.events; create policy can_select on public.events for select to authenticated using (((status = ANY (ARRAY['published'::text, 'cancelled'::text])) OR (organizer_id = (select auth.uid()))) or (select private.is_staff()));
drop policy if exists can_insert on public.events; create policy can_insert on public.events for insert to authenticated with check (((organizer_id = (select auth.uid())) AND (select private.is_active_member()) AND (( SELECT private.is_approved_organizer() AS is_approved_organizer) OR (select private.is_staff()))));
drop policy if exists can_update on public.events; create policy can_update on public.events for update to authenticated using ((((organizer_id = (select auth.uid())) AND ( SELECT private.is_approved_organizer() AS is_approved_organizer) AND (select private.is_active_member())) OR (select private.is_staff()))) with check (((organizer_id = (select auth.uid())) OR (select private.is_staff())));
drop policy if exists can_delete on public.events; create policy can_delete on public.events for delete to authenticated using (((organizer_id = (select auth.uid())) AND (status = 'draft'::text)));
-- forum_categories
drop policy if exists admin_all on public.forum_categories; drop policy if exists read_all on public.forum_categories;
drop policy if exists can_select on public.forum_categories; create policy can_select on public.forum_categories for select to anon, authenticated using (true);
drop policy if exists can_insert on public.forum_categories; create policy can_insert on public.forum_categories for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.forum_categories; create policy can_update on public.forum_categories for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.forum_categories; create policy can_delete on public.forum_categories for delete to authenticated using ((select private.is_admin()));
-- forums
drop policy if exists admin_all on public.forums; drop policy if exists read_open on public.forums;
drop policy if exists can_select_visitor on public.forums; create policy can_select_visitor on public.forums for select to anon using ((status <> 'hidden'::text));
drop policy if exists can_select on public.forums; create policy can_select on public.forums for select to authenticated using ((select private.is_admin()) or (status <> 'hidden'::text));
drop policy if exists can_insert on public.forums; create policy can_insert on public.forums for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.forums; create policy can_update on public.forums for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.forums; create policy can_delete on public.forums for delete to authenticated using ((select private.is_admin()));
-- inventory
drop policy if exists admin_all on public.inventory; drop policy if exists read_active on public.inventory;
drop policy if exists can_select_visitor on public.inventory; create policy can_select_visitor on public.inventory for select to anon using ((EXISTS ( SELECT 1 FROM public.product_variants v WHERE (v.id = inventory.variant_id))));
drop policy if exists can_select on public.inventory; create policy can_select on public.inventory for select to authenticated using ((select private.is_admin()) or (EXISTS ( SELECT 1 FROM public.product_variants v WHERE (v.id = inventory.variant_id))));
drop policy if exists can_insert on public.inventory; create policy can_insert on public.inventory for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.inventory; create policy can_update on public.inventory for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.inventory; create policy can_delete on public.inventory for delete to authenticated using ((select private.is_admin()));
-- membership_payments
drop policy if exists admin_read on public.membership_payments; drop policy if exists own_read on public.membership_payments;
drop policy if exists can_select on public.membership_payments; create policy can_select on public.membership_payments for select to authenticated using ((select private.is_admin()) or (user_id = (select auth.uid())));
-- membership_plans
drop policy if exists admin_all on public.membership_plans; drop policy if exists read_active on public.membership_plans;
drop policy if exists can_select_visitor on public.membership_plans; create policy can_select_visitor on public.membership_plans for select to anon using ((is_active OR private.has_plan(id)));
drop policy if exists can_select on public.membership_plans; create policy can_select on public.membership_plans for select to authenticated using ((select private.is_admin()) or (is_active OR private.has_plan(id)));
drop policy if exists can_insert on public.membership_plans; create policy can_insert on public.membership_plans for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.membership_plans; create policy can_update on public.membership_plans for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.membership_plans; create policy can_delete on public.membership_plans for delete to authenticated using ((select private.is_admin()));
-- order_items
drop policy if exists admin_read on public.order_items; drop policy if exists own_read on public.order_items;
drop policy if exists can_select on public.order_items; create policy can_select on public.order_items for select to authenticated using ((select private.is_admin()) or (EXISTS ( SELECT 1 FROM public.orders o WHERE ((o.id = order_items.order_id) AND (o.user_id = (select auth.uid()))))));
-- orders
drop policy if exists admin_read on public.orders; drop policy if exists admin_update on public.orders; drop policy if exists own_read on public.orders;
drop policy if exists can_select on public.orders; create policy can_select on public.orders for select to authenticated using ((select private.is_admin()) or (user_id = (select auth.uid())));
drop policy if exists can_update on public.orders; create policy can_update on public.orders for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
-- product_variants
drop policy if exists admin_all on public.product_variants; drop policy if exists read_active on public.product_variants;
drop policy if exists can_select_visitor on public.product_variants; create policy can_select_visitor on public.product_variants for select to anon using ((is_active AND (EXISTS ( SELECT 1 FROM public.products p WHERE (p.id = product_variants.product_id)))));
drop policy if exists can_select on public.product_variants; create policy can_select on public.product_variants for select to authenticated using ((select private.is_admin()) or (is_active AND (EXISTS ( SELECT 1 FROM public.products p WHERE (p.id = product_variants.product_id)))));
drop policy if exists can_insert on public.product_variants; create policy can_insert on public.product_variants for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.product_variants; create policy can_update on public.product_variants for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.product_variants; create policy can_delete on public.product_variants for delete to authenticated using ((select private.is_admin()));
-- products
drop policy if exists admin_all on public.products; drop policy if exists read_active on public.products;
drop policy if exists can_select_visitor on public.products; create policy can_select_visitor on public.products for select to anon using ((status = 'active'::text));
drop policy if exists can_select on public.products; create policy can_select on public.products for select to authenticated using ((select private.is_admin()) or (status = 'active'::text));
drop policy if exists can_insert on public.products; create policy can_insert on public.products for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.products; create policy can_update on public.products for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.products; create policy can_delete on public.products for delete to authenticated using ((select private.is_admin()));
-- profiles
drop policy if exists own_read on public.profiles; drop policy if exists own_update on public.profiles; drop policy if exists staff_read on public.profiles;
drop policy if exists can_select on public.profiles; create policy can_select on public.profiles for select to authenticated using ((id = (select auth.uid())) or (select private.is_staff()));
drop policy if exists can_update on public.profiles; create policy can_update on public.profiles for update to authenticated using ((id = (select auth.uid()))) with check ((id = (select auth.uid())));
-- progress_files
drop policy if exists own_delete on public.progress_files; drop policy if exists own_insert on public.progress_files; drop policy if exists own_read on public.progress_files; drop policy if exists staff_read on public.progress_files;
drop policy if exists can_select on public.progress_files; create policy can_select on public.progress_files for select to authenticated using ((user_id = (select auth.uid())) or (select private.is_staff()));
drop policy if exists can_insert on public.progress_files; create policy can_insert on public.progress_files for insert to authenticated with check (((user_id = (select auth.uid())) AND (select private.is_active_member()) AND (file_path ~~ (((select auth.uid()))::text || '/%'::text)) AND (EXISTS ( SELECT 1 FROM public.badge_progress p WHERE ((p.id = progress_files.progress_id) AND (p.user_id = (select auth.uid())))))));
drop policy if exists can_delete on public.progress_files; create policy can_delete on public.progress_files for delete to authenticated using (((user_id = (select auth.uid())) AND (EXISTS ( SELECT 1 FROM public.badge_progress p WHERE ((p.id = progress_files.progress_id) AND (p.status = ANY (ARRAY['active'::text, 'needs_revision'::text])))))));
-- quiz_attempts
drop policy if exists own_read on public.quiz_attempts; drop policy if exists staff_read on public.quiz_attempts;
drop policy if exists can_select on public.quiz_attempts; create policy can_select on public.quiz_attempts for select to authenticated using ((user_id = (select auth.uid())) or (select private.is_staff()));
-- seasonal_challenges
drop policy if exists admin_all on public.seasonal_challenges; drop policy if exists read_published on public.seasonal_challenges;
drop policy if exists can_select_visitor on public.seasonal_challenges; create policy can_select_visitor on public.seasonal_challenges for select to anon using ((status = 'published'::public.publish_status));
drop policy if exists can_select on public.seasonal_challenges; create policy can_select on public.seasonal_challenges for select to authenticated using ((select private.is_admin()) or (status = 'published'::public.publish_status));
drop policy if exists can_insert on public.seasonal_challenges; create policy can_insert on public.seasonal_challenges for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.seasonal_challenges; create policy can_update on public.seasonal_challenges for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.seasonal_challenges; create policy can_delete on public.seasonal_challenges for delete to authenticated using ((select private.is_admin()));
-- shipments
drop policy if exists admin_all on public.shipments; drop policy if exists own_read on public.shipments;
drop policy if exists can_select on public.shipments; create policy can_select on public.shipments for select to authenticated using ((select private.is_admin()) or (EXISTS ( SELECT 1 FROM public.orders o WHERE ((o.id = shipments.order_id) AND (o.user_id = (select auth.uid()))))));
drop policy if exists can_insert on public.shipments; create policy can_insert on public.shipments for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.shipments; create policy can_update on public.shipments for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.shipments; create policy can_delete on public.shipments for delete to authenticated using ((select private.is_admin()));
-- shipping_rates
drop policy if exists admin_all on public.shipping_rates; drop policy if exists read_active on public.shipping_rates;
drop policy if exists can_select_visitor on public.shipping_rates; create policy can_select_visitor on public.shipping_rates for select to anon using (is_active);
drop policy if exists can_select on public.shipping_rates; create policy can_select on public.shipping_rates for select to authenticated using ((select private.is_admin()) or is_active);
drop policy if exists can_insert on public.shipping_rates; create policy can_insert on public.shipping_rates for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.shipping_rates; create policy can_update on public.shipping_rates for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.shipping_rates; create policy can_delete on public.shipping_rates for delete to authenticated using ((select private.is_admin()));
-- site_settings
drop policy if exists admin_all on public.site_settings; drop policy if exists read_public on public.site_settings;
drop policy if exists can_select_visitor on public.site_settings; create policy can_select_visitor on public.site_settings for select to anon using (is_public);
drop policy if exists can_select on public.site_settings; create policy can_select on public.site_settings for select to authenticated using ((select private.is_admin()) or is_public);
drop policy if exists can_insert on public.site_settings; create policy can_insert on public.site_settings for insert to authenticated with check ((select private.is_admin()));
drop policy if exists can_update on public.site_settings; create policy can_update on public.site_settings for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists can_delete on public.site_settings; create policy can_delete on public.site_settings for delete to authenticated using ((select private.is_admin()));
-- subscriptions
drop policy if exists admin_read on public.subscriptions; drop policy if exists own_read on public.subscriptions;
drop policy if exists can_select on public.subscriptions; create policy can_select on public.subscriptions for select to authenticated using ((select private.is_admin()) or (user_id = (select auth.uid())));
-- user_roles
drop policy if exists admin_read on public.user_roles; drop policy if exists own_read on public.user_roles;
drop policy if exists can_select on public.user_roles; create policy can_select on public.user_roles for select to authenticated using ((select private.is_admin()) or (user_id = (select auth.uid())));
notify pgrst, 'reload schema';
