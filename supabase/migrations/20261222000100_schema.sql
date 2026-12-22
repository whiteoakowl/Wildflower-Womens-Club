-- Wildflower Women's Club: core schema
create extension if not exists pg_trgm with schema extensions;
create schema if not exists private; -- helpers never exposed through the API

create type public.app_role as enum ('admin','moderator');
create type public.publish_status as enum ('draft','published','archived');
create type public.difficulty as enum ('beginner','intermediate','advanced');
create type public.verification_method as enum ('self','evidence','review','quiz','instructor');

-- ───────── Members ─────────
create table public.states (
  code char(2) primary key, name text not null unique
);
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 60),
  certificate_name text check (char_length(certificate_name) <= 80),
  avatar_path text, bio text check (char_length(bio) <= 1000),
  state_code char(2) references public.states(code), city text check (char_length(city) <= 80),
  interests text[] not null default '{}',
  visibility text not null default 'members' check (visibility in ('private','members','public')),
  show_location boolean not null default true, show_badges boolean not null default true,
  adult_confirmed_at timestamptz, suspended_until timestamptz, suspended_reason text,
  stripe_customer_id text unique,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
create table public.user_roles (
  user_id uuid not null references public.profiles(id) on delete cascade, role public.app_role not null,
  granted_by uuid references public.profiles(id) on delete set null, created_at timestamptz not null default now(),
  primary key (user_id, role)
);
create table public.user_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  notify jsonb not null default '{}'::jsonb,     -- {"forum_reply":{"app":true,"email":false}, ...}; missing = on
  dashboard jsonb not null default '{}'::jsonb,  -- {"hidden":["challenges"]}
  badge_book jsonb not null default '{}'::jsonb, -- cover, layout, journal inclusion
  updated_at timestamptz not null default now()
);

-- ───────── Membership ─────────
create table public.membership_plans (
  id uuid primary key default gen_random_uuid(), slug text not null unique, name text not null, description text,
  billing_interval text not null check (billing_interval in ('free','month','year')),
  price_cents integer check (price_cents >= 0), currency char(3) not null default 'usd',
  benefits text[] not null default '{}',
  features text[] not null default '{}', -- guides, guide_downloads, forums, events_rsvp, submit_proposals
  stripe_product_id text, stripe_price_id text unique,
  is_active boolean not null default false, is_highlighted boolean not null default false, position int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint paid_plan_ready check (billing_interval = 'free' or not is_active or (price_cents > 0 and stripe_price_id is not null))
);
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
  plan_id uuid references public.membership_plans(id), stripe_subscription_id text not null unique,
  status text not null check (status in ('incomplete','incomplete_expired','trialing','active','past_due','canceled','unpaid','paused')),
  current_period_start timestamptz, current_period_end timestamptz, cancel_at_period_end boolean not null default false,
  canceled_at timestamptz, last_event_at timestamptz not null default to_timestamp(0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on public.subscriptions(user_id, status);
create index on public.subscriptions(plan_id);
create table public.membership_payments ( -- membership invoices; merchandise lives in orders
  id uuid primary key default gen_random_uuid(), user_id uuid references public.profiles(id) on delete set null,
  stripe_invoice_id text not null unique, stripe_subscription_id text, amount_cents int not null, currency char(3) not null default 'usd',
  status text not null, hosted_invoice_url text, created_at timestamptz not null default now()
);
create index on public.membership_payments(user_id);
create table public.stripe_events ( -- webhook idempotency ledger
  id text primary key, type text not null, status text not null default 'processing' check (status in ('processing','processed','failed')),
  error text, received_at timestamptz not null default now(), processed_at timestamptz
);

-- ───────── Badges ─────────
create table public.categories (
  id uuid primary key default gen_random_uuid(), slug text not null unique, name text not null, description text,
  safety_note text, color text not null default '#4d7a45', position int not null default 0, is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create sequence public.badge_code_seq;
create table public.badges (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default 'WWC-' || lpad(nextval('public.badge_code_seq')::text, 3, '0'),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'), name text not null, category_id uuid not null references public.categories(id),
  also_in uuid[] not null default '{}', -- further categories the badge is listed under
  description text not null default '', mission text not null default '',
  difficulty public.difficulty not null default 'beginner',
  hours_min numeric(6,1), hours_max numeric(6,1), check (hours_max is null or hours_min is null or hours_max >= hours_min),
  setting text not null default 'both' check (setting in ('indoor','outdoor','both')),
  location_type text not null default 'home' check (location_type in ('home','garden','community','destination','farm','water','anywhere')),
  participation text not null default 'either' check (participation in ('individual','group','either')),
  materials text[] not null default '{}', cost_min_cents int check (cost_min_cents >= 0), cost_max_cents int, cost_note text,
  prerequisites text, objectives text[] not null default '{}', instructions text not null default '',
  reference_materials jsonb not null default '[]', -- [{title,url}]
  final_accomplishment text not null default '', evidence_note text, safety_note text,
  verification public.verification_method not null default 'self', quiz_pass_percent int not null default 80 check (quiz_pass_percent between 1 and 100),
  seasons text[] not null default '{}', interests text[] not null default '{}', skills text[] not null default '{}',
  art_path text, -- /patches/x.webp (bundled) or storage path in badge-artwork
  print_art_path text,
  status public.publish_status not null default 'draft', is_featured boolean not null default false,
  earned_count int not null default 0, started_count int not null default 0,
  search tsvector, published_at timestamptz, created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on public.badges(category_id); create index on public.badges(status, name);
create index badges_search_idx on public.badges using gin(search);
create index on public.badges using gin(seasons); create index on public.badges using gin(interests);
create table public.badge_requirements (
  id uuid primary key default gen_random_uuid(), badge_id uuid not null references public.badges(id) on delete cascade,
  position int not null default 0, title text not null, detail text, is_optional boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on public.badge_requirements(badge_id, position);
create table public.badge_quiz_questions ( -- answers are never readable by members; see get_quiz / submit_quiz
  id uuid primary key default gen_random_uuid(), badge_id uuid not null references public.badges(id) on delete cascade, position int not null default 0,
  question text not null, options text[] not null check (cardinality(options) between 2 and 6), correct_index int not null check (correct_index >= 0), explanation text,
  check (correct_index < cardinality(options))
);
create index on public.badge_quiz_questions(badge_id);
create table public.badge_guides (
  id uuid primary key default gen_random_uuid(), badge_id uuid not null unique references public.badges(id) on delete cascade,
  title text not null, subtitle text, access_level text not null default 'member' check (access_level in ('free','member')),
  status public.publish_status not null default 'draft', version int not null default 1,
  published_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.badge_guide_pages (
  id uuid primary key default gen_random_uuid(), guide_id uuid not null references public.badge_guides(id) on delete cascade, position int not null default 0,
  kind text not null check (kind in ('cover','introduction','mission','objectives','materials','preparation','steps','education','activity','worksheet','checklist','journal','completion','reflection','certificate','image')),
  title text not null default '', body text not null default '',
  items jsonb not null default '[]', -- list entries, worksheet prompts, or steps
  image_path text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on public.badge_guide_pages(guide_id, position);
create table public.guide_versions (
  id uuid primary key default gen_random_uuid(), guide_id uuid not null references public.badge_guides(id) on delete cascade, version int not null,
  snapshot jsonb not null, note text, created_by uuid references public.profiles(id) on delete set null, created_at timestamptz not null default now(), unique (guide_id, version)
);
create table public.badge_resources (
  id uuid primary key default gen_random_uuid(), badge_id uuid not null references public.badges(id) on delete cascade, title text not null, description text,
  kind text not null default 'pdf' check (kind in ('pdf','link','worksheet')), file_path text, url text check (url ~ '^https://'), position int not null default 0,
  created_at timestamptz not null default now(), check (file_path is not null or url is not null)
);
create index on public.badge_resources(badge_id);
create table public.digital_patch_assets (
  id uuid primary key default gen_random_uuid(), badge_id uuid not null references public.badges(id) on delete cascade, label text not null default 'Standard',
  web_path text not null, print_path text, shape text not null default 'round', diameter_mm int default 76, thread_colors text[] not null default '{}',
  is_limited_edition boolean not null default false, is_current boolean not null default true, created_at timestamptz not null default now()
);
create index on public.digital_patch_assets(badge_id);

-- ───────── Earning ─────────
create table public.badge_progress (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
  badge_id uuid not null references public.badges(id) on delete restrict,
  status text not null default 'active' check (status in ('active','submitted','needs_revision','completed','paused')),
  reflection text check (char_length(reflection) <= 8000), started_at timestamptz not null default now(), updated_at timestamptz not null default now(), completed_at timestamptz,
  unique (user_id, badge_id)
);
create index on public.badge_progress(badge_id);
create table public.badge_requirement_completions (
  progress_id uuid not null references public.badge_progress(id) on delete cascade, requirement_id uuid not null references public.badge_requirements(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade, note text check (char_length(note) <= 2000), completed_at timestamptz not null default now(),
  primary key (progress_id, requirement_id)
);
create index on public.badge_requirement_completions(user_id); create index on public.badge_requirement_completions(requirement_id);
create table public.progress_files (
  id uuid primary key default gen_random_uuid(), progress_id uuid not null references public.badge_progress(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade,
  file_path text not null unique, file_name text not null check (char_length(file_name) <= 200), mime_type text not null, caption text check (char_length(caption) <= 300), created_at timestamptz not null default now()
);
create index on public.progress_files(progress_id); create index on public.progress_files(user_id);
create table public.badge_submissions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, badge_id uuid not null references public.badges(id) on delete restrict,
  progress_id uuid not null references public.badge_progress(id) on delete cascade, method public.verification_method not null,
  statement text check (char_length(statement) <= 5000), instructor_name text, instructor_credentials text,
  status text not null default 'pending' check (status in ('pending','approved','needs_revision','rejected')),
  feedback text, reviewed_by uuid references public.profiles(id) on delete set null, reviewed_at timestamptz, created_at timestamptz not null default now()
);
create unique index one_pending_submission on public.badge_submissions(progress_id) where status = 'pending';
create index on public.badge_submissions(status, created_at); create index on public.badge_submissions(user_id); create index on public.badge_submissions(badge_id);
create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, badge_id uuid not null references public.badges(id) on delete cascade,
  score int not null, passed boolean not null, answers int[] not null, created_at timestamptz not null default now()
);
create index on public.quiz_attempts(user_id, badge_id);
create table public.earned_badges ( -- permanent record: guarded by trigger, no update/delete grants
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, badge_id uuid not null references public.badges(id) on delete restrict,
  badge_name text not null, method public.verification_method not null, submission_id uuid references public.badge_submissions(id) on delete set null,
  requirements_snapshot jsonb not null default '[]', awarded_by uuid references public.profiles(id) on delete set null, earned_at timestamptz not null default now(), unique (user_id, badge_id)
);
create index on public.earned_badges(badge_id);

-- ───────── Awards & certificates ─────────
create table public.awards (
  id uuid primary key default gen_random_uuid(), slug text not null unique, name text not null, description text not null default '',
  kind text not null check (kind in ('level','collection','category','seasonal','service','milestone','annual','lifetime')),
  art_path text, print_art_path text, auto_issue boolean not null default true, is_limited_edition boolean not null default false,
  position int not null default 0, status public.publish_status not null default 'draft', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.seasonal_challenges (
  id uuid primary key default gen_random_uuid(), slug text not null unique, name text not null, season text not null check (season in ('spring','summer','autumn','winter','special')),
  tagline text, description text not null default '', starts_on date not null, ends_on date not null check (ends_on >= starts_on), art_path text,
  award_id uuid references public.awards(id) on delete set null, tasks_required int, status public.publish_status not null default 'draft',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.challenge_tasks (
  id uuid primary key default gen_random_uuid(), challenge_id uuid not null references public.seasonal_challenges(id) on delete cascade, position int not null default 0,
  title text not null, detail text, badge_id uuid references public.badges(id) on delete set null
);
create index on public.challenge_tasks(challenge_id);
create table public.challenge_participation (
  id uuid primary key default gen_random_uuid(), challenge_id uuid not null references public.seasonal_challenges(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(), completed_at timestamptz, unique (challenge_id, user_id)
);
create index on public.challenge_participation(user_id);
create table public.challenge_task_completions (
  participation_id uuid not null references public.challenge_participation(id) on delete cascade, task_id uuid not null references public.challenge_tasks(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade, completed_at timestamptz not null default now(), primary key (participation_id, task_id)
);
create table public.award_rules ( -- an award is met when ALL of its rules are met
  id uuid primary key default gen_random_uuid(), award_id uuid not null references public.awards(id) on delete cascade,
  rule_type text not null check (rule_type in ('badge_count','category_count','category_complete','specific_badges','challenge_complete')),
  threshold int check (threshold > 0), category_id uuid references public.categories(id), badge_ids uuid[] not null default '{}', challenge_id uuid references public.seasonal_challenges(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (case rule_type when 'badge_count' then threshold is not null when 'category_count' then threshold is not null and category_id is not null
    when 'category_complete' then category_id is not null when 'specific_badges' then cardinality(badge_ids) > 0 else challenge_id is not null end)
);
create index on public.award_rules(award_id);
create table public.earned_awards (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, award_id uuid not null references public.awards(id) on delete restrict,
  award_name text not null, status text not null default 'issued' check (status in ('pending','issued','declined')), note text,
  issued_by uuid references public.profiles(id) on delete set null, earned_at timestamptz not null default now(), unique (user_id, award_id)
);
create index on public.earned_awards(award_id); create index on public.earned_awards(status) where status = 'pending';
create table public.certificate_templates (
  id uuid primary key default gen_random_uuid(), kind text not null unique check (kind in ('badge','category','seasonal','collection','service','milestone','annual','lifetime')),
  heading text not null default 'Certificate of Achievement', body text not null default 'for completing {title}', signature_name text, signature_title text, accent_color text not null default '#6d3a75',
  updated_at timestamptz not null default now()
);
create table public.certificates (
  id uuid primary key default gen_random_uuid(), certificate_number text not null unique, user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null, title text not null, recipient_name text not null, description text not null default '', art_path text, issued_at timestamptz not null default now(),
  earned_badge_id uuid unique references public.earned_badges(id) on delete cascade, earned_award_id uuid unique references public.earned_awards(id) on delete cascade
);
create index on public.certificates(user_id);

-- ───────── Journals ─────────
create table public.journals (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, title text not null check (char_length(title) between 1 and 120), created_at timestamptz not null default now()
);
create index on public.journals(user_id);
create table public.journal_entries (
  id uuid primary key default gen_random_uuid(), journal_id uuid not null references public.journals(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade,
  badge_id uuid references public.badges(id) on delete set null, title text not null check (char_length(title) between 1 and 160), body text not null default '' check (char_length(body) <= 20000),
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 8), entry_date date not null default current_date, include_in_book boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on public.journal_entries(user_id, entry_date desc); create index on public.journal_entries(journal_id); create index on public.journal_entries(badge_id);

-- ───────── Forums ─────────
create table public.forum_categories (id uuid primary key default gen_random_uuid(), slug text not null unique, name text not null, description text, position int not null default 0);
create table public.forums (
  id uuid primary key default gen_random_uuid(), category_id uuid not null references public.forum_categories(id), badge_id uuid unique references public.badges(id) on delete restrict,
  slug text not null unique, name text not null, description text, status text not null default 'open' check (status in ('open','locked','hidden')),
  post_count int not null default 0, last_activity_at timestamptz, position int not null default 0, created_at timestamptz not null default now()
);
create index on public.forums(category_id);
create table public.forum_posts (
  id uuid primary key default gen_random_uuid(), forum_id uuid not null references public.forums(id), author_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'discussion' check (kind in ('discussion','question','project','tip')), title text not null check (char_length(title) between 3 and 160), body text not null check (char_length(body) between 1 and 12000),
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 6), is_pinned boolean not null default false, is_locked boolean not null default false,
  status text not null default 'visible' check (status in ('visible','hidden','deleted')), comment_count int not null default 0, reaction_count int not null default 0,
  last_activity_at timestamptz not null default now(), search tsvector generated always as (to_tsvector('english', title || ' ' || body)) stored,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on public.forum_posts(forum_id, is_pinned desc, last_activity_at desc); create index on public.forum_posts(author_id); create index on public.forum_posts using gin(search);
create table public.forum_comments (
  id uuid primary key default gen_random_uuid(), post_id uuid not null references public.forum_posts(id) on delete cascade, parent_id uuid references public.forum_comments(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade, body text not null check (char_length(body) between 1 and 6000),
  status text not null default 'visible' check (status in ('visible','hidden','deleted')), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on public.forum_comments(post_id, created_at); create index on public.forum_comments(author_id); create index on public.forum_comments(parent_id);
create table public.forum_reactions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, post_id uuid references public.forum_posts(id) on delete cascade, comment_id uuid references public.forum_comments(id) on delete cascade,
  kind text not null default 'heart' check (kind in ('heart','bloom','helpful')), created_at timestamptz not null default now(), check (num_nonnulls(post_id, comment_id) = 1),
  unique nulls not distinct (user_id, post_id, comment_id, kind)
);
create index on public.forum_reactions(post_id); create index on public.forum_reactions(comment_id);
create table public.forum_reports (
  id uuid primary key default gen_random_uuid(), reporter_id uuid references public.profiles(id) on delete set null, post_id uuid references public.forum_posts(id) on delete cascade, comment_id uuid references public.forum_comments(id) on delete cascade,
  member_id uuid references public.profiles(id) on delete cascade, reason text not null check (reason in ('spam','harassment','unsafe_advice','privacy','off_topic','other')), details text check (char_length(details) <= 2000),
  status text not null default 'open' check (status in ('open','actioned','dismissed')), resolution text, handled_by uuid references public.profiles(id) on delete set null, handled_at timestamptz, created_at timestamptz not null default now(),
  check (num_nonnulls(post_id, comment_id, member_id) = 1)
);
create index on public.forum_reports(status, created_at);
create table public.blocked_users (blocker_id uuid not null references public.profiles(id) on delete cascade, blocked_id uuid not null references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), primary key (blocker_id, blocked_id), check (blocker_id <> blocked_id));

-- ───────── Events ─────────
create table public.city_hubs (
  id uuid primary key default gen_random_uuid(), state_code char(2) not null references public.states(code), city text not null, slug text not null unique, description text,
  latitude numeric(8,5) check (latitude between -90 and 90), longitude numeric(8,5) check (longitude between -180 and 180), is_active boolean not null default true, created_at timestamptz not null default now(), unique (state_code, city)
);
create table public.city_hub_followers (hub_id uuid references public.city_hubs(id) on delete cascade, user_id uuid references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), primary key (hub_id, user_id));
create table public.event_organizers (
  user_id uuid primary key references public.profiles(id) on delete cascade, status text not null default 'pending' check (status in ('pending','approved','rejected','revoked')),
  state_code char(2) references public.states(code), city text, experience text not null check (char_length(experience) between 20 and 3000), agreed_to_guidelines boolean not null default false,
  review_note text, reviewed_by uuid references public.profiles(id) on delete set null, reviewed_at timestamptz, created_at timestamptz not null default now()
);
create table public.events (
  id uuid primary key default gen_random_uuid(), organizer_id uuid not null references public.profiles(id) on delete cascade, hub_id uuid references public.city_hubs(id) on delete set null,
  title text not null check (char_length(title) between 4 and 140), description text not null check (char_length(description) between 10 and 6000),
  kind text not null check (kind in ('crafting','gardening','nature_walk','book_club','museum','historical_tour','outdoor','service','seasonal','workshop','social')),
  starts_at timestamptz not null, ends_at timestamptz not null, timezone text not null default 'America/New_York', check (ends_at > starts_at),
  is_online boolean not null default false, venue_name text, -- public place name only; exact address & links live in event_private_details
  state_code char(2) references public.states(code), city text, latitude numeric(8,5), longitude numeric(8,5),
  capacity int check (capacity > 0), photo_path text, going_count int not null default 0,
  status text not null default 'pending' check (status in ('draft','pending','published','rejected','cancelled')), review_note text, cancel_reason text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), check (is_online or (state_code is not null and city is not null))
);
create index on public.events(status, starts_at); create index on public.events(state_code, city); create index on public.events(organizer_id); create index on public.events(hub_id);
create table public.event_private_details (event_id uuid primary key references public.events(id) on delete cascade, address text, online_url text check (online_url ~ '^https://'), notes text);
create table public.event_rsvps (
  event_id uuid not null references public.events(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade, status text not null check (status in ('going','waitlist','cancelled')),
  reminded_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), primary key (event_id, user_id)
);
create index on public.event_rsvps(user_id);
create table public.event_saves (event_id uuid references public.events(id) on delete cascade, user_id uuid references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), primary key (event_id, user_id));
create table public.event_reports (
  id uuid primary key default gen_random_uuid(), event_id uuid not null references public.events(id) on delete cascade, reporter_id uuid references public.profiles(id) on delete set null, reason text not null, details text check (char_length(details) <= 2000),
  status text not null default 'open' check (status in ('open','actioned','dismissed')), handled_by uuid references public.profiles(id) on delete set null, handled_at timestamptz, created_at timestamptz not null default now()
);

-- ───────── Shop ─────────
create table public.products (
  id uuid primary key default gen_random_uuid(), slug text not null unique, name text not null, description text not null default '',
  category text not null check (category in ('patches','books','displays','uniform')), subcategory text, badge_id uuid references public.badges(id) on delete set null, award_id uuid references public.awards(id) on delete set null,
  images text[] not null default '{}', dimensions text, is_limited_edition boolean not null default false, is_bundle boolean not null default false, requires_shipping boolean not null default true,
  is_personalized boolean not null default false, -- printed Badge Book: snapshot of the member's own book
  stripe_product_id text, status text not null default 'draft' check (status in ('draft','active','archived')), is_featured boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on public.products(status, category); create index on public.products(badge_id);
create table public.product_variants (
  id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products(id) on delete cascade, sku text not null unique, name text not null default 'Standard', size text, color text,
  price_cents int check (price_cents > 0), compare_at_cents int check (compare_at_cents > 0), weight_grams int, position int not null default 0, is_active boolean not null default true, created_at timestamptz not null default now()
);
create index on public.product_variants(product_id);
create table public.inventory (variant_id uuid primary key references public.product_variants(id) on delete cascade, quantity int not null default 0 check (quantity >= 0), track_quantity boolean not null default true, updated_at timestamptz not null default now());
create table public.bundle_items (product_id uuid references public.products(id) on delete cascade, variant_id uuid references public.product_variants(id) on delete restrict, quantity int not null default 1 check (quantity > 0), primary key (product_id, variant_id));
create table public.shipping_rates (id uuid primary key default gen_random_uuid(), name text not null, amount_cents int not null check (amount_cents >= 0), free_over_cents int, min_days int, max_days int, is_active boolean not null default true, position int not null default 0);
create sequence public.order_number_seq start 1001;
create table public.orders (
  id uuid primary key default gen_random_uuid(), order_number text not null unique default 'WF-' || nextval('public.order_number_seq'), user_id uuid references public.profiles(id) on delete set null, email text,
  status text not null default 'pending' check (status in ('pending','paid','processing','shipped','delivered','cancelled','expired','refunded','partially_refunded')),
  subtotal_cents int not null default 0, discount_cents int not null default 0, shipping_cents int not null default 0, tax_cents int not null default 0, total_cents int not null default 0, refunded_cents int not null default 0, currency char(3) not null default 'usd',
  stripe_checkout_session_id text unique, stripe_payment_intent_id text unique, receipt_url text, shipping_name text, shipping_address jsonb,
  created_at timestamptz not null default now(), paid_at timestamptz, updated_at timestamptz not null default now()
);
create index on public.orders(user_id); create index on public.orders(status, created_at desc);
create table public.order_notes ( -- staff only; kept apart so members cannot read it on their own order
  order_id uuid primary key references public.orders(id) on delete cascade, note text not null default '', updated_at timestamptz not null default now()
);
create table public.order_items (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id) on delete cascade, variant_id uuid references public.product_variants(id) on delete set null, product_id uuid references public.products(id) on delete set null,
  product_name text not null, variant_name text, sku text, unit_price_cents int not null, quantity int not null check (quantity between 1 and 50), customization jsonb
);
create index on public.order_items(order_id); create index on public.order_items(variant_id);
create table public.shipments (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id) on delete cascade, carrier text not null, tracking_number text, tracking_url text check (tracking_url ~ '^https://'),
  status text not null default 'shipped' check (status in ('preparing','shipped','delivered','returned')), shipped_at timestamptz not null default now(), delivered_at timestamptz, created_at timestamptz not null default now()
);
create index on public.shipments(order_id);

-- ───────── Suggestions ─────────
create table public.badge_requests (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, name text not null check (char_length(name) between 3 and 100), category_id uuid references public.categories(id),
  description text not null, reason text, activities text, accomplishments text, difficulty public.difficulty, comments text,
  status text not null default 'pending' check (status in ('pending','needs_revision','approved','rejected','converted')), feedback text, badge_id uuid references public.badges(id) on delete set null,
  reviewed_by uuid references public.profiles(id) on delete set null, reviewed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on public.badge_requests(status); create index on public.badge_requests(user_id);
create table public.custom_badge_proposals (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, title text not null check (char_length(title) between 3 and 100), description text not null, mission text not null, category_id uuid references public.categories(id),
  objectives text[] not null default '{}', requirements text[] not null default '{}', guide_content text, artwork_idea text, artwork_path text, materials text[] not null default '{}', difficulty public.difficulty, supporting_references text,
  status text not null default 'pending' check (status in ('pending','needs_revision','approved','rejected','converted')), feedback text, badge_id uuid references public.badges(id) on delete set null,
  reviewed_by uuid references public.profiles(id) on delete set null, reviewed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on public.custom_badge_proposals(status); create index on public.custom_badge_proposals(user_id);

-- ───────── Site, messaging, audit ─────────
create table public.announcements (id uuid primary key default gen_random_uuid(), title text not null, body text not null, link text, audience text not null default 'members' check (audience in ('public','members')), starts_at timestamptz not null default now(), ends_at timestamptz, is_published boolean not null default false, created_at timestamptz not null default now());
create table public.notifications (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, kind text not null, title text not null, body text, link text, read_at timestamptz, created_at timestamptz not null default now());
create index on public.notifications(user_id, created_at desc); create index on public.notifications(user_id) where read_at is null;
create table public.email_templates (key text primary key, name text not null, subject text not null, body text not null, is_optional boolean not null default true, is_enabled boolean not null default true, sent_by text not null default 'app' check (sent_by in ('app','supabase_auth')), updated_at timestamptz not null default now());
create table public.email_outbox (id uuid primary key default gen_random_uuid(), user_id uuid references public.profiles(id) on delete cascade, template_key text not null references public.email_templates(key), vars jsonb not null default '{}', status text not null default 'queued' check (status in ('queued','sending','sent','failed','expired')), attempts int not null default 0, error text, provider_id text, created_at timestamptz not null default now(), sent_at timestamptz);
create index on public.email_outbox(status, created_at);
create table public.downloads (id uuid primary key default gen_random_uuid(), title text not null, description text, kind text not null default 'booklet' check (kind in ('booklet','worksheet','collection_sheet','guide','other')), file_path text not null, access_level text not null default 'member' check (access_level in ('free','member')), is_published boolean not null default false, download_count int not null default 0, created_at timestamptz not null default now());
create table public.site_settings (key text primary key, value jsonb not null, is_public boolean not null default false, updated_at timestamptz not null default now());
create table public.contact_messages (id uuid primary key default gen_random_uuid(), user_id uuid references public.profiles(id) on delete set null, name text not null, email text not null, topic text not null default 'general', message text not null check (char_length(message) between 5 and 5000), status text not null default 'open' check (status in ('open','closed')), created_at timestamptz not null default now());
create table public.audit_logs (id bigint generated always as identity primary key, actor_id uuid, action text not null, entity text not null, entity_id text, changes jsonb, created_at timestamptz not null default now());
create index on public.audit_logs(created_at desc); create index on public.audit_logs(entity, entity_id);
create table private.rate_events (id bigint generated always as identity primary key, bucket text not null, created_at timestamptz not null default now());
create index on private.rate_events(bucket, created_at);
