-- Privileges first, then row level security on every table.
grant usage on schema public to anon, authenticated, service_role;
grant usage on schema private to anon, authenticated, service_role;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on all functions in schema public, private to service_role;
grant execute on function private.is_admin(), private.is_staff(), private.is_active_member(), private.has_feature(text), private.is_blocked_pair(uuid), private.can_view_badges_of(uuid), private.owns_event(uuid), private.is_attending(uuid), private.is_approved_organizer(), private.is_review_file(text), private.has_plan(uuid) to anon, authenticated;
grant execute on function public.verify_certificate(text) to anon, authenticated;
grant execute on function public.start_badge(uuid), public.pause_badge(uuid), public.submit_badge(uuid, text, text, text), public.get_quiz(uuid), public.submit_quiz(uuid, int[]), public.recommended_badges(int), public.toggle_challenge_task(uuid),
  public.moderate_content(text, uuid, text), public.rsvp_event(uuid, boolean), public.event_roster(uuid), public.message_attendees(uuid, text), public.cancel_event(uuid, text),
  public.review_submission(uuid, text, text), public.admin_award_badge(uuid, uuid), public.admin_decide_award(uuid, uuid, boolean, text), public.admin_reevaluate_awards(uuid), public.set_member_suspension(uuid, timestamptz, text), public.set_member_role(uuid, public.app_role, boolean),
  public.review_event(uuid, boolean, text), public.review_organizer(uuid, text, text), public.review_suggestion(text, uuid, text, text), public.convert_suggestion(text, uuid), public.publish_guide(uuid, boolean, text), public.restore_guide_version(uuid), public.reorder_guide_pages(uuid, uuid[]), public.create_patch_products(int, int), public.admin_find_member(text), public.admin_member_email(uuid) to authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

grant all on all tables in schema public to service_role; grant all on all sequences in schema public to service_role;
revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to anon, authenticated;
grant insert, update, delete on all tables in schema public to authenticated;
grant usage on all sequences in schema public to authenticated;
-- Written only by database functions or the service role:
revoke insert, update, delete on public.earned_badges, public.earned_awards, public.certificates, public.badge_submissions, public.quiz_attempts, public.badge_progress, public.subscriptions, public.membership_payments, public.stripe_events, public.orders, public.order_items, public.audit_logs,
  public.email_outbox, public.notifications, public.event_rsvps, public.user_roles, public.challenge_participation, public.challenge_task_completions, public.profiles, public.member_directory, public.guide_versions, public.contact_messages, public.event_organizers, public.states from authenticated;
revoke select on public.stripe_events, public.email_outbox, public.audit_logs, public.contact_messages, public.user_roles, public.badge_quiz_questions from anon;
-- Column-level writes: a member can never set moderation, billing or count columns.
grant update (display_name, certificate_name, avatar_path, bio, state_code, city, interests, visibility, show_location, show_badges) on public.profiles to authenticated;
grant update (reflection) on public.badge_progress to authenticated;
grant update (read_at), delete on public.notifications to authenticated;
grant update (status) on public.orders to authenticated;
grant update (status) on public.contact_messages to authenticated;
grant insert (user_id, state_code, city, experience, agreed_to_guidelines) on public.event_organizers to authenticated;
revoke insert, update, delete on public.forum_posts, public.forum_comments, public.events, public.badge_requests, public.custom_badge_proposals from authenticated;
grant insert (forum_id, author_id, kind, title, body, photo_paths), update (kind, title, body, photo_paths) on public.forum_posts to authenticated;
grant insert (post_id, parent_id, author_id, body), update (body) on public.forum_comments to authenticated;
grant insert (id, organizer_id, title, description, kind, starts_at, ends_at, timezone, is_online, venue_name, state_code, city, latitude, longitude, capacity, photo_path, status), update (title, description, kind, starts_at, ends_at, timezone, is_online, venue_name, state_code, city, latitude, longitude, capacity, photo_path, status), delete on public.events to authenticated;
grant insert (user_id, name, category_id, description, reason, activities, accomplishments, difficulty, comments), update (name, category_id, description, reason, activities, accomplishments, difficulty, comments, status) on public.badge_requests to authenticated;
grant insert (user_id, title, description, mission, category_id, objectives, requirements, guide_content, artwork_idea, artwork_path, materials, difficulty, supporting_references), update (title, description, mission, category_id, objectives, requirements, guide_content, artwork_idea, artwork_path, materials, difficulty, supporting_references, status) on public.custom_badge_proposals to authenticated;

do $$ declare t text; begin for t in select tablename from pg_tables where schemaname = 'public' loop execute format('alter table public.%I enable row level security', t); end loop; end $$;

-- Admin full access to catalogue & configuration tables
do $$ declare t text; begin
  foreach t in array array['membership_plans','categories','badges','badge_requirements','badge_quiz_questions','badge_guides','badge_guide_pages','badge_resources','digital_patch_assets','awards','award_rules','seasonal_challenges','challenge_tasks','certificate_templates','forum_categories','forums','city_hubs','products','product_variants','inventory','bundle_items','shipping_rates','shipments','order_notes','announcements','email_templates','downloads','site_settings'] loop
    execute format('create policy admin_all on public.%I for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', t); end loop;
  foreach t in array array['subscriptions','membership_payments','stripe_events','audit_logs','email_outbox','orders','order_items','contact_messages','guide_versions','user_roles','badge_requests','custom_badge_proposals'] loop
    execute format('create policy admin_read on public.%I for select to authenticated using ((select private.is_admin()))', t); end loop;
  foreach t in array array['profiles','badge_progress','badge_requirement_completions','progress_files','badge_submissions','quiz_attempts','earned_badges','earned_awards','certificates','forum_reports','event_reports','event_organizers','events','event_private_details','event_rsvps','challenge_participation'] loop
    execute format('create policy staff_read on public.%I for select to authenticated using ((select private.is_staff()))', t); end loop;
end $$;

-- Public catalogue
create policy read_all on public.states for select to anon, authenticated using (true);
create policy read_active on public.membership_plans for select to anon, authenticated using (is_active or private.has_plan(id)); -- closing a plan to newcomers must not affect its members
create policy read_active on public.categories for select to anon, authenticated using (is_active);
create policy read_published on public.badges for select to anon, authenticated using (status = 'published' or (status = 'archived' and exists (select 1 from public.earned_badges e where e.badge_id = badges.id and e.user_id = (select auth.uid()))));
create policy read_published on public.badge_requirements for select to anon, authenticated using (exists (select 1 from public.badges b where b.id = badge_id));
create policy read_published on public.digital_patch_assets for select to anon, authenticated using (exists (select 1 from public.badges b where b.id = badge_id));
create policy read_published on public.badge_guides for select to anon, authenticated using (status = 'published' and exists (select 1 from public.badges b where b.id = badge_id));
create policy read_entitled on public.badge_guide_pages for select to anon, authenticated using (exists (select 1 from public.badge_guides g where g.id = guide_id and g.status = 'published' and (g.access_level = 'free' or (select private.has_feature('guides')) or exists (select 1 from public.earned_badges e where e.badge_id = g.badge_id and e.user_id = (select auth.uid())))));
create policy read_entitled on public.badge_resources for select to authenticated using (exists (select 1 from public.badges b where b.id = badge_id) and ((select private.has_feature('guides')) or exists (select 1 from public.earned_badges e where e.badge_id = badge_resources.badge_id and e.user_id = (select auth.uid()))));
create policy read_published on public.awards for select to anon, authenticated using (status = 'published' or exists (select 1 from public.earned_awards e where e.award_id = awards.id and e.user_id = (select auth.uid())));
create policy read_published on public.award_rules for select to anon, authenticated using (exists (select 1 from public.awards a where a.id = award_id));
create policy read_published on public.seasonal_challenges for select to anon, authenticated using (status = 'published');
create policy read_published on public.challenge_tasks for select to anon, authenticated using (exists (select 1 from public.seasonal_challenges c where c.id = challenge_id));
create policy read_all on public.certificate_templates for select to authenticated using (true);
create policy read_all on public.forum_categories for select to anon, authenticated using (true);
create policy read_open on public.forums for select to anon, authenticated using (status <> 'hidden');
create policy read_active on public.city_hubs for select to anon, authenticated using (is_active);
create policy read_active on public.products for select to anon, authenticated using (status = 'active');
create policy read_active on public.product_variants for select to anon, authenticated using (is_active and exists (select 1 from public.products p where p.id = product_id));
create policy read_active on public.inventory for select to anon, authenticated using (exists (select 1 from public.product_variants v where v.id = variant_id));
create policy read_active on public.bundle_items for select to anon, authenticated using (exists (select 1 from public.products p where p.id = product_id));
create policy read_active on public.shipping_rates for select to anon, authenticated using (is_active);
create policy read_live on public.announcements for select to anon, authenticated using (is_published and starts_at <= now() and (ends_at is null or ends_at > now()) and (audience = 'public' or (select auth.uid()) is not null));
create policy read_public on public.site_settings for select to anon, authenticated using (is_public);
create policy read_entitled on public.downloads for select to authenticated using (is_published and (access_level = 'free' or (select private.has_feature('guide_downloads'))));

-- Members: own rows
create policy own_read on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy own_update on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy own_read on public.user_roles for select to authenticated using (user_id = (select auth.uid()));
create policy own on public.user_preferences for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_read on public.subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy own_read on public.membership_payments for select to authenticated using (user_id = (select auth.uid()));
create policy own_read on public.badge_progress for select to authenticated using (user_id = (select auth.uid()));
create policy own_update on public.badge_progress for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_read on public.badge_requirement_completions for select to authenticated using (user_id = (select auth.uid()));
create policy own_insert on public.badge_requirement_completions for insert to authenticated with check (user_id = (select auth.uid()) and (select private.is_active_member()) and exists (select 1 from public.badge_progress p join public.badge_requirements r on r.badge_id = p.badge_id where p.id = progress_id and r.id = requirement_id and p.user_id = (select auth.uid()) and p.status in ('active','needs_revision')));
create policy own_update on public.badge_requirement_completions for update to authenticated using (user_id = (select auth.uid()) and exists (select 1 from public.badge_progress p where p.id = progress_id and p.status in ('active','needs_revision'))) with check (user_id = (select auth.uid()));
create policy own_delete on public.badge_requirement_completions for delete to authenticated using (user_id = (select auth.uid()) and exists (select 1 from public.badge_progress p where p.id = progress_id and p.status in ('active','needs_revision')));
revoke update on public.badge_requirement_completions from authenticated; grant update (note) on public.badge_requirement_completions to authenticated;
create policy own_read on public.progress_files for select to authenticated using (user_id = (select auth.uid()));
create policy own_insert on public.progress_files for insert to authenticated with check (user_id = (select auth.uid()) and (select private.is_active_member()) and file_path like (select auth.uid())::text || '/%' and exists (select 1 from public.badge_progress p where p.id = progress_id and p.user_id = (select auth.uid())));
create policy own_delete on public.progress_files for delete to authenticated using (user_id = (select auth.uid()) and exists (select 1 from public.badge_progress p where p.id = progress_id and p.status in ('active','needs_revision')));
revoke update on public.progress_files from authenticated;
create policy own_read on public.badge_submissions for select to authenticated using (user_id = (select auth.uid()));
create policy own_read on public.quiz_attempts for select to authenticated using (user_id = (select auth.uid()));
create policy read_visible on public.earned_badges for select to anon, authenticated using (user_id = (select auth.uid()) or private.can_view_badges_of(user_id));
create policy read_visible on public.earned_awards for select to anon, authenticated using (user_id = (select auth.uid()) or (status = 'issued' and private.can_view_badges_of(user_id)));
create policy own_read on public.certificates for select to authenticated using (user_id = (select auth.uid()));
create policy own_read on public.challenge_participation for select to authenticated using (user_id = (select auth.uid()));
create policy own_read on public.challenge_task_completions for select to authenticated using (user_id = (select auth.uid()));
create policy own on public.journals for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own on public.journal_entries for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and exists (select 1 from public.journals j where j.id = journal_id and j.user_id = (select auth.uid())) and not exists (select 1 from unnest(photo_paths) p where p not like (select auth.uid())::text || '/%'));
create policy own_read on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy own_update on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_delete on public.notifications for delete to authenticated using (user_id = (select auth.uid()));
create policy own_read on public.orders for select to authenticated using (user_id = (select auth.uid()));
create policy admin_update on public.orders for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy own_read on public.order_items for select to authenticated using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = (select auth.uid())));
create policy own_read on public.shipments for select to authenticated using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = (select auth.uid())));
create policy admin_update on public.contact_messages for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy own_read on public.badge_requests for select to authenticated using (user_id = (select auth.uid()));
create policy own_insert on public.badge_requests for insert to authenticated with check (user_id = (select auth.uid()) and (select private.is_active_member()));
create policy own_revise on public.badge_requests for update to authenticated using (user_id = (select auth.uid()) and status in ('pending','needs_revision')) with check (user_id = (select auth.uid()) and status = 'pending');
create policy own_read on public.custom_badge_proposals for select to authenticated using (user_id = (select auth.uid()));
create policy own_insert on public.custom_badge_proposals for insert to authenticated with check (user_id = (select auth.uid()) and (select private.is_active_member()) and (select private.has_feature('submit_proposals')) and (artwork_path is null or artwork_path like (select auth.uid())::text || '/%'));
create policy own_revise on public.custom_badge_proposals for update to authenticated using (user_id = (select auth.uid()) and status in ('pending','needs_revision')) with check (user_id = (select auth.uid()) and status = 'pending' and (artwork_path is null or artwork_path like (select auth.uid())::text || '/%'));

-- Forums: gated by membership feature, blocks and moderation state
create policy read_forum on public.forum_posts for select to authenticated using ((select private.is_staff()) or ((select private.has_feature('forums')) and (status = 'visible' or (author_id = (select auth.uid()) and status = 'hidden')) and not private.is_blocked_pair(author_id) and exists (select 1 from public.forums f where f.id = forum_id)));
create policy write_forum on public.forum_posts for insert to authenticated with check (author_id = (select auth.uid()) and (select private.is_active_member()) and (select private.has_feature('forums')) and exists (select 1 from public.forums f where f.id = forum_id and (f.status = 'open' or (select private.is_staff()))) and not exists (select 1 from unnest(photo_paths) p where p not like (select auth.uid())::text || '/%'));
create policy edit_own on public.forum_posts for update to authenticated using (author_id = (select auth.uid()) and status = 'visible' and not is_locked and (select private.is_active_member())) with check (author_id = (select auth.uid()) and not exists (select 1 from unnest(photo_paths) p where p not like (select auth.uid())::text || '/%'));
create policy read_forum on public.forum_comments for select to authenticated using ((select private.is_staff()) or ((select private.has_feature('forums')) and status = 'visible' and not private.is_blocked_pair(author_id) and exists (select 1 from public.forum_posts p where p.id = post_id)));
create policy write_forum on public.forum_comments for insert to authenticated with check (author_id = (select auth.uid()) and (select private.is_active_member()) and (select private.has_feature('forums')) and exists (select 1 from public.forum_posts p join public.forums f on f.id = p.forum_id where p.id = post_id and p.status = 'visible' and ((not p.is_locked and f.status = 'open') or (select private.is_staff()))));
create policy edit_own on public.forum_comments for update to authenticated using (author_id = (select auth.uid()) and status = 'visible' and (select private.is_active_member())) with check (author_id = (select auth.uid()));
create policy read_forum on public.forum_reactions for select to authenticated using ((select private.has_feature('forums')));
create policy own_insert on public.forum_reactions for insert to authenticated with check (user_id = (select auth.uid()) and (select private.is_active_member()) and ((post_id is not null and exists (select 1 from public.forum_posts p where p.id = post_id)) or (comment_id is not null and exists (select 1 from public.forum_comments c where c.id = comment_id))));
create policy own_delete on public.forum_reactions for delete to authenticated using (user_id = (select auth.uid()));
revoke update on public.forum_reactions from authenticated;
create policy own_insert on public.forum_reports for insert to authenticated with check (reporter_id = (select auth.uid()) and status = 'open' and handled_by is null);
create policy staff_update on public.forum_reports for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));
revoke delete on public.forum_reports from authenticated;
create policy own on public.blocked_users for all to authenticated using (blocker_id = (select auth.uid())) with check (blocker_id = (select auth.uid()));

-- Events
create policy read_published on public.events for select to anon, authenticated using (status in ('published','cancelled') or organizer_id = (select auth.uid()));
create policy organizer_insert on public.events for insert to authenticated with check (organizer_id = (select auth.uid()) and (select private.is_active_member()) and ((select private.is_approved_organizer()) or (select private.is_staff())));
create policy organizer_update on public.events for update to authenticated using ((organizer_id = (select auth.uid()) and (select private.is_approved_organizer()) and (select private.is_active_member())) or (select private.is_staff())) with check (organizer_id = (select auth.uid()) or (select private.is_staff()));
create policy organizer_delete_draft on public.events for delete to authenticated using (organizer_id = (select auth.uid()) and status = 'draft');
create policy read_private on public.event_private_details for select to authenticated using (private.is_attending(event_id) or private.owns_event(event_id));
create policy organizer_write on public.event_private_details for insert to authenticated with check (private.owns_event(event_id) or (select private.is_staff()));
create policy organizer_update on public.event_private_details for update to authenticated using (private.owns_event(event_id) or (select private.is_staff())) with check (private.owns_event(event_id) or (select private.is_staff()));
create policy own_read on public.event_rsvps for select to authenticated using (user_id = (select auth.uid()));
create policy own on public.event_saves for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own on public.city_hub_followers for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_read on public.event_organizers for select to authenticated using (user_id = (select auth.uid()));
create policy own_apply on public.event_organizers for insert to authenticated with check (user_id = (select auth.uid()) and agreed_to_guidelines and (select private.is_active_member()));
create policy own_insert on public.event_reports for insert to authenticated with check (reporter_id = (select auth.uid()) and status = 'open' and handled_by is null);
create policy staff_update on public.event_reports for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

-- Storage ------------------------------------------------------------------------------
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', true, 3145728, array['image/jpeg','image/png','image/webp']),
  ('badge-artwork', 'badge-artwork', true, 10485760, array['image/jpeg','image/png','image/webp']),
  ('product-images', 'product-images', true, 8388608, array['image/jpeg','image/png','image/webp']),
  ('event-photos', 'event-photos', true, 6291456, array['image/jpeg','image/png','image/webp']),
  ('guide-images', 'guide-images', false, 10485760, array['image/jpeg','image/png']),
  ('member-uploads', 'member-uploads', false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf']),
  ('forum-photos', 'forum-photos', false, 6291456, array['image/jpeg','image/png','image/webp']),
  ('certificates', 'certificates', false, 10485760, array['application/pdf']),
  ('documents', 'documents', false, 52428800, array['application/pdf'])
on conflict (id) do nothing;
create policy "admins manage club files" on storage.objects for all to authenticated using (bucket_id in ('badge-artwork','product-images','guide-images','documents','certificates') and (select private.is_admin())) with check (bucket_id in ('badge-artwork','product-images','guide-images','documents','certificates') and (select private.is_admin()));
create policy "members read own files" on storage.objects for select to authenticated using (bucket_id in ('member-uploads','certificates','avatars','event-photos') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "members add own files" on storage.objects for insert to authenticated with check (bucket_id in ('avatars','member-uploads','forum-photos','event-photos') and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.is_active_member()));
create policy "members remove own files" on storage.objects for delete to authenticated using (bucket_id in ('avatars','member-uploads','forum-photos','event-photos') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "staff read submissions" on storage.objects for select to authenticated using (bucket_id = 'member-uploads' and (select private.is_staff()) and private.is_review_file(name));
create policy "forum members read photos" on storage.objects for select to authenticated using (bucket_id = 'forum-photos' and (select private.has_feature('forums')));
