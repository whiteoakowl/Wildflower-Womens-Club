-- Room for the new badges: five categories, more kinds of guidebook page, replaceable downloads, and one function that adds badges.
-- Safe to run more than once. It only adds. Badges, guides, progress, and awards that already exist are not changed.
insert into public.categories(slug, name, description, color, safety_note, position) values
  ('fitness-and-movement', 'Fitness and Movement', 'Find the kinds of movement that feel good to you.', '#b4532a', 'General education, not medical advice. Start gently, stop if something hurts, and check with a clinician first if you are pregnant, injured, or managing a health condition. These badges are about function and enjoyment, never weight or appearance.', 13),
  ('health-and-wellness', 'Health and Wellness', 'Learn how your body works and how to look after it.', '#3f7f6e', 'General education, not medical advice, diagnosis, or treatment. Talk with a qualified health professional about your own health.', 14),
  ('outdoor-fitness-and-challenges', 'Outdoor Fitness and Challenges', 'Take your movement outside and bring a friend.', '#4a6b2f', 'Check the weather, tell someone your plan, carry water, and choose routes that suit your body. Check with a clinician first if you have a health concern.', 15),
  ('first-aid-and-personal-health', 'First Aid and Personal Health', 'Be ready to help, and to speak up for your own care.', '#a23b46', 'These badges are education, not certification. Take a hands-on class from a recognized provider to learn first aid and CPR. In an emergency, call your local emergency number.', 16),
  ('mind-body-and-self-care', 'Mind, Body, and Self-Care', 'Slow down, breathe, and tend to yourself.', '#5f5a94', 'These practices support everyday wellbeing. They do not replace care from a mental health professional. In the United States you can call or text 988 at any time for support in a crisis.', 17)
on conflict do nothing;

alter table public.badge_guide_pages drop constraint if exists badge_guide_pages_kind_check;
alter table public.badge_guide_pages add constraint badge_guide_pages_kind_check check (kind in ('cover','introduction','mission','objectives','materials','preparation','steps','education','activity','worksheet','checklist','journal','completion','reflection','certificate','image','vocabulary','safety','skills','projects','facts','coloring','review'));

-- An uploaded PDF can stand in for a download the site makes. Older versions stay in the list, switched off.
alter table public.badge_resources
  add column if not exists replaces text,
  add column if not exists version int not null default 1,
  add column if not exists is_current boolean not null default true;
alter table public.badge_resources drop constraint if exists badge_resources_replaces_check;
alter table public.badge_resources add constraint badge_resources_replaces_check check (replaces is null or (replaces in ('guide','worksheets','activity','projects','skills','completion','journal') and file_path is not null));
create or replace function private.resource_version() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.replaces is null then return new; end if;
  if tg_op = 'INSERT' or new.replaces is distinct from old.replaces then
    select coalesce(max(version), 0) + 1 into new.version from public.badge_resources where badge_id = new.badge_id and replaces = new.replaces and id <> new.id;
  end if;
  if new.is_current then update public.badge_resources set is_current = false where badge_id = new.badge_id and replaces = new.replaces and is_current and id <> new.id; end if;
  return new;
end $$;
drop trigger if exists resource_version on public.badge_resources;
create trigger resource_version before insert or update on public.badge_resources for each row execute function private.resource_version();
revoke all on function private.resource_version() from public, anon, authenticated;
drop policy if exists read_entitled on public.badge_resources;
create policy read_entitled on public.badge_resources for select to authenticated using (is_current and exists (select 1 from public.badges b where b.id = badge_id) and ((select private.has_feature('guides')) or exists (select 1 from public.earned_badges e where e.badge_id = badge_resources.badge_id and e.user_id = (select auth.uid()))));

-- What a patch maker needs to know beyond the thread colors.
alter table public.digital_patch_assets add column if not exists production_notes text;

-- Adds badges with their steps, quizzes, guidebooks, and patches. A badge whose web address is already taken is left exactly as it is.
create or replace function public.install_badges(p_badges jsonb) returns int language plpgsql security definer set search_path = '' as $$
declare s jsonb; b uuid; g uuid; n int := 0;
begin
  perform private.require_admin();
  if jsonb_typeof(p_badges) <> 'array' or jsonb_array_length(p_badges) > 40 then raise exception 'Add up to 40 badges at a time.'; end if;
  for s in select value from jsonb_array_elements(p_badges) loop
    b := null;
    insert into public.badges(slug, name, category_id, position, description, mission, difficulty, hours_min, hours_max, setting, location_type, participation, materials, cost_min_cents, cost_max_cents, prerequisites, objectives, instructions, reference_materials, final_accomplishment, evidence_note, safety_note, verification, seasons, interests, skills, art_path, print_art_path, status)
      select x.slug, x.name, c.id, (select coalesce(max(o.position), 0) from public.badges o where o.category_id = c.id), x.description, x.mission, x.difficulty, x.hours_min, x.hours_max, x.setting, x.location_type, x.participation, x.materials, x.cost_min_cents, x.cost_max_cents, x.prerequisites, x.objectives, x.instructions, coalesce(x.reference_materials, '[]'), x.final_accomplishment, x.evidence_note, x.safety_note, x.verification, x.seasons, x.interests, x.skills, '/patches/' || x.slug || '.webp', '/patches/print/' || x.slug || '.jpg', 'published'
      from jsonb_to_record(s) as x(slug text, category text, name text, description text, mission text, difficulty public.difficulty, hours_min numeric, hours_max numeric, setting text, location_type text, participation text, materials text[], cost_min_cents int, cost_max_cents int, prerequisites text, objectives text[], instructions text, reference_materials jsonb, final_accomplishment text, evidence_note text, safety_note text, verification public.verification_method, seasons text[], interests text[], skills text[])
      join public.categories c on c.slug = x.category on conflict (slug) do nothing returning id into b;
    if b is null then
      if not exists (select 1 from public.badges where slug = s ->> 'slug') then raise exception 'The category % is missing.', s ->> 'category'; end if;
      continue;
    end if;
    n := n + 1;
    insert into public.badge_requirements(badge_id, position, title, detail, is_optional) select b, r.n, r.v ->> 'title', r.v ->> 'text', coalesce((r.v ->> 'optional')::boolean, false) from jsonb_array_elements(s -> 'requirements') with ordinality r(v, n);
    insert into public.badge_quiz_questions(badge_id, position, question, options, correct_index, explanation) select b, q.n, q.v ->> 'question', array(select jsonb_array_elements_text(q.v -> 'options')), (q.v ->> 'correct_index')::int, q.v ->> 'explanation' from jsonb_array_elements(coalesce(s -> 'quiz', '[]')) with ordinality q(v, n);
    insert into public.digital_patch_assets(badge_id, web_path, print_path, diameter_mm, thread_colors, production_notes) values (b, '/patches/' || (s ->> 'slug') || '.webp', '/patches/print/' || (s ->> 'slug') || '.jpg', 76, array(select jsonb_array_elements_text(coalesce(s -> 'threads', '[]'))), s ->> 'production_notes');
    select id into g from public.badge_guides where badge_id = b;
    insert into public.badge_guide_pages(guide_id, position, kind, title, body, items) select g, (p.v ->> 'position')::int, p.v ->> 'kind', p.v ->> 'title', coalesce(p.v ->> 'body', ''), coalesce(p.v -> 'items', '[]') from jsonb_array_elements(s -> 'pages') p(v);
    update public.badge_guides set title = (s ->> 'name') || ' Guidebook', status = 'published', published_at = now() where id = g;
    insert into public.guide_versions(guide_id, version, note, snapshot) select g, 1, 'First edition', jsonb_agg(to_jsonb(p) - 'guide_id' - 'created_at' - 'updated_at' order by p.position) from public.badge_guide_pages p where p.guide_id = g on conflict do nothing;
  end loop;
  return n;
end $$;
-- Puts badges, or categories, in the order an administrator chose.
create or replace function public.set_order(p_kind text, p_ids uuid[]) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_kind = 'badges' then update public.badges b set position = o.n from unnest(p_ids) with ordinality o(id, n) where b.id = o.id and not b.is_challenge and b.position is distinct from o.n;
  elsif p_kind = 'categories' then update public.categories c set position = o.n from unnest(p_ids) with ordinality o(id, n) where c.id = o.id and c.position is distinct from o.n;
  else raise exception 'Unknown list.'; end if;
end $$;
revoke all on function public.install_badges(jsonb), public.set_order(text, uuid[]) from public, anon, authenticated;
grant execute on function public.install_badges(jsonb), public.set_order(text, uuid[]) to authenticated, service_role;
notify pgrst, 'reload schema';
select 'The new badges are ready to add. Next: Admin portal, New badges and order, Add all.' as done;
