-- The club's full name, Wilderwyn Wildflower Club, in the site's own text and in the welcome sent to new accounts.
-- Safe to run more than once. It never touches accounts, badges earned, progress, orders, prices, or Stripe fields.
do $wf$
declare c record; o text; n text;
begin
  for o, n in values ('Welcome to Wilderwyn Club, Wildflower!', 'Welcome to Wilderwyn Wildflower Club!'), ('Wilderwyn Club', 'Wilderwyn Wildflower Club'), ('Wilderwyn Wildflowers Club', 'Wilderwyn Wildflower Club') loop
    for c in select * from (values ('site_settings','value','jsonb'), ('email_templates','subject','text'), ('email_templates','body','text'), ('membership_plans','name','text'), ('membership_plans','description','text'),
      ('forums','description','text'), ('forum_categories','description','text'), ('products','name','text'), ('products','description','text'), ('categories','description','text'), ('badges','description','text'), ('badge_guides','title','text'), ('badge_guide_pages','title','text'), ('badge_guide_pages','body','text'),
      ('awards','description','text'), ('seasonal_challenges','description','text'), ('certificate_templates','body','text'), ('certificate_templates','signature_name','text'), ('certificate_templates','signature_title','text'), ('announcements','title','text'), ('announcements','body','text'), ('downloads','title','text'), ('downloads','description','text'),
      ('notifications','title','text')) v(t, col, kind) loop
      execute format('update public.%I set %I = replace(%I::text, $1, $2)::%s where strpos(%I::text, $1) > 0', c.t, c.col, c.col, c.kind, c.col) using o, n;
    end loop;
  end loop;
end $wf$;
create or replace function private.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare nm text := left(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 60);
begin
  if char_length(nm) < 2 then nm := 'Wilderwyn Wildflower'; end if;
  insert into public.profiles(id, display_name, adult_confirmed_at) values (new.id, nm, case when new.raw_user_meta_data ->> 'adult_confirmed' = 'true' then now() end);
  insert into public.user_preferences(user_id) values (new.id);
  insert into public.journals(user_id, title) values (new.id, 'My Wildflower Journal');
  if new.email_confirmed_at is not null then perform private.notify(new.id, 'welcome', 'Welcome to Wilderwyn Wildflower Club!', 'Your badge book is open to the first page. Your next adventure awaits.', '/badges', jsonb_build_object('name', nm)); end if;
  return new;
end $$;
create or replace function private.handle_user_confirmed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(new.id, 'welcome', 'Welcome to Wilderwyn Wildflower Club!', 'Your badge book is open to the first page. Your next adventure awaits.', '/badges', jsonb_build_object('name', (select display_name from public.profiles where id = new.id)));
  return new;
end $$;

