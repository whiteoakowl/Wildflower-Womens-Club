-- Wilderwyn Club: new name in the site's own text, and city totals for the homepage map.
-- Safe to run more than once. It never touches accounts, badges, progress, orders, prices, or Stripe fields,
-- and it leaves any wording that was already edited in the admin portal as it is.
do $wf$
declare c record; o text; q text := chr(8217);
begin
  -- The old name, wherever the site's own content uses it.
  foreach o in array array['Wildflower Women''s Club', 'Wildflower Women' || q || 's Club', 'Wildflower Club'] loop
    for c in select * from (values ('site_settings','value','jsonb'), ('email_templates','subject','text'), ('email_templates','body','text'), ('membership_plans','name','text'), ('membership_plans','description','text'),
      ('forums','description','text'), ('forum_categories','description','text'), ('products','name','text'), ('products','description','text'), ('categories','description','text'), ('badges','description','text'), ('badge_guides','title','text'), ('badge_guide_pages','title','text'), ('badge_guide_pages','body','text'),
      ('awards','description','text'), ('seasonal_challenges','description','text'), ('certificate_templates','body','text'), ('certificate_templates','signature_name','text'), ('certificate_templates','signature_title','text'), ('announcements','title','text'), ('announcements','body','text'), ('downloads','title','text'), ('downloads','description','text'),
      ('notifications','title','text')) v(t, col, kind) loop
      execute format('update public.%I set %I = replace(%I::text, $1, $2)::%s where strpos(%I::text, $1) > 0', c.t, c.col, c.col, c.kind, c.col) using o, 'Wilderwyn Club';
    end loop;
  end loop;
  -- New homepage wording, one line at a time, only where the original is still there.
  for c in select * from (values
    ('hero_title', 'A lifetime of adventures, one badge at a time.', 'Collect experiences, not just badges.'),
    ('hero_text', 'An independent club for adult women who want to try things, make things, and go places. Join on your own and earn badges at your own pace.', 'Wilderwyn Club is an independent club for curious, adventurous adult women. Learn a skill, make something, go somewhere new, and earn a badge for it. Join on your own, at your own pace.'),
    ('cta_label', 'Start exploring', 'Find your next adventure'), ('intro_title', 'Your club, your pace', 'There' || q || 's a Wildflower in every woman'),
    ('intro_text', 'There are no troops, no leaders, and no ranks to climb. You choose a badge, follow its guide, and do something real. When you finish, the patch is yours for good.', 'When you join Wilderwyn Club, you become a Wilderwyn Wildflower. There are no troops, no leaders, and no ranks to climb. You choose a badge, follow its guide, and do something real. When you finish, the patch is yours for good.')) v(k, was, now_is) loop
    update public.site_settings set value = jsonb_set(value, array[c.k], to_jsonb(c.now_is)) where key = 'homepage' and value ->> c.k = c.was;
  end loop;
  update public.site_settings set value = jsonb_set(value, '{sections}', jsonb_build_array(jsonb_build_object('title', 'What is a Wilderwyn Wildflower?', 'body', 'A member of Wilderwyn Club. Everyone who joins is a Wilderwyn Wildflower, or a Wildflower for short, on any plan.')) || (value -> 'sections'))
    where key = 'page_faq' and jsonb_typeof(value -> 'sections') = 'array' and strpos(value::text, 'Wilderwyn Wildflower') = 0;
  update public.site_settings set value = replace(value::text, 'Your email address is never shown to other members. Journal entries are private.', 'Your email address is never shown to other members. Journal entries are private. If you add a city and state, our homepage map counts you in that city without your name. Hide your location or make your profile private to be left out.')::jsonb
    where key = 'page_privacy' and strpos(value::text, 'homepage map') = 0;
  -- Emails and shop names.
  update public.email_templates set subject = 'Welcome to Wilderwyn Club, Wildflower!' where key = 'welcome' and subject = 'Welcome to Wilderwyn Club';
  update public.email_templates set body = replace(body, 'Your badge book is open to the first page. There are', 'You are now a Wilderwyn Wildflower. Your badge book is open to the first page. There are') where key = 'welcome' and strpos(body, 'Wilderwyn Wildflower') = 0;
  update public.email_templates set body = replace(body, 'Every badge guide is open to you.', 'Every Wilderwyn Badge Guide is open to you. Your next adventure awaits.') where key = 'membership_confirmed';
  update public.email_templates set body = replace(body, 'another season with the club.', 'another season as a Wilderwyn Wildflower.') where key = 'subscription_renewed';
  for c in select * from (values ('printed-badge-guide', 'Printed Badge Guide', 'Printed Wilderwyn Badge Guide'), ('wildflower-journal', 'Wildflower Journal', 'Wilderwyn Journal'), ('wildflower-sweatshirt', 'Wildflower Sweatshirt', 'Wilderwyn Sweatshirt'), ('canvas-tote', 'Wildflower Canvas Tote', 'Wilderwyn Canvas Tote'), ('field-hat', 'Wildflower Field Hat', 'Wilderwyn Field Hat')) v(s, was, now_is) loop
    update public.products set name = c.now_is where slug = c.s and name = c.was;
  end loop;
end $wf$;

-- New accounts: same steps as before, with the new welcome.
create or replace function private.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare nm text := left(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 60);
begin
  if char_length(nm) < 2 then nm := 'Wilderwyn Wildflower'; end if;
  insert into public.profiles(id, display_name, adult_confirmed_at) values (new.id, nm, case when new.raw_user_meta_data ->> 'adult_confirmed' = 'true' then now() end);
  insert into public.user_preferences(user_id) values (new.id);
  insert into public.journals(user_id, title) values (new.id, 'My Wildflower Journal');
  if new.email_confirmed_at is not null then perform private.notify(new.id, 'welcome', 'Welcome to Wilderwyn Club, Wildflower!', 'Your badge book is open to the first page. Your next adventure awaits.', '/badges', jsonb_build_object('name', nm)); end if;
  return new;
end $$;
create or replace function private.handle_user_confirmed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(new.id, 'welcome', 'Welcome to Wilderwyn Club, Wildflower!', 'Your badge book is open to the first page. Your next adventure awaits.', '/badges', jsonb_build_object('name', (select display_name from public.profiles where id = new.id)));
  return new;
end $$;

-- Homepage map: how many members per city. Only the web server may call it, and it returns no names or ids.
create or replace function public.member_places() returns table(city text, state_code text, state text, members bigint) language sql stable security definer set search_path = '' as $$
  select lower(trim(p.city)), s.code::text, s.name, count(*) from public.profiles p join public.states s on s.code = p.state_code
  where trim(p.city) <> '' and p.show_location and p.visibility <> 'private' and p.deleted_at is null and (p.suspended_until is null or p.suspended_until < now())
  group by 1, 2, 3 $$;
revoke all on function public.member_places() from public, anon, authenticated;
grant execute on function public.member_places() to service_role;
