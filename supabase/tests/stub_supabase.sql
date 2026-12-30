-- The smallest Supabase-shaped database the 20260917 migrations need, so they
-- can be executed and tested against a throwaway local Postgres before anyone
-- applies them to production. Not a copy of the real schema: only the columns
-- these migrations and tests actually touch.

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
  if not exists (select 1 from pg_roles where rolname = 'postgres') then create role postgres; end if;
end $$;

create schema if not exists auth;
create schema if not exists private;

create table if not exists auth.users (id uuid primary key default gen_random_uuid());

-- Supabase's own auth.uid(), reproduced faithfully enough to test RLS: it reads
-- the subject out of the request's JWT claims, which is exactly what PostgREST
-- sets per connection. Without it, any policy written the normal Supabase way
-- cannot be executed here at all, which would mean RLS was the one thing the
-- verifier could not check.
create or replace function auth.uid() returns uuid
language sql stable
as $$
  select nullif(current_setting('request.jwt.claims', true)::json ->> 'sub', '')::uuid;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id),
  email text,
  full_name text,
  plan text default 'free',
  subscription_status text default 'free',
  stripe_customer_id text unique,
  stripe_subscription_id text,
  trial_ends_at timestamptz,
  current_period_end timestamptz,
  upgraded_at timestamptz,
  stories_this_month int default 0,
  total_stories int default 0,
  monthly_story_limit_override int,
  applied_access_code text,
  story_preferences jsonb not null default '{}'::jsonb,
  is_active boolean default true,
  is_internal boolean not null default false,
  referral_code text,
  referred_by uuid,
  last_seen_at timestamptz,
  last_story_at timestamptz,
  first_story_created_at timestamptz
);

create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id),
  created_at timestamptz default now(),
  content text,
  observations text,
  word_count integer,
  age_group text,
  -- Nullable on purpose: 20260922_child_interests_never_null exists precisely
  -- to give these a default, so the stub must start in the broken shape the
  -- migration is there to fix, or the migration would be tested against a
  -- database that never had the problem.
  outcomes text[],
  next_steps text[]
);

create table if not exists public.child_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id),
  name text,
  interests text[],
  created_at timestamptz default now()
);

-- From 20260615_learning_loop_profiles.sql, which this checker does not replay.
-- 20261112_rate_limit_long_windows.sql indexes it, so it must exist first.
create table if not exists private.rate_limits (
  scope text not null,
  key_hash text not null,
  window_start timestamptz not null,
  request_count integer not null default 0,
  primary key (scope, key_hash, window_start)
);

create table if not exists private.stripe_webhook_events (
  event_id text primary key,
  type text not null,
  status text not null default 'processing',
  processed_at timestamptz default now(),
  error text
);

-- Supabase's default privileges: tables in public are granted to the client
-- roles, and only row level security stands between them and the data. The
-- tests rely on this being true, exactly as it is in production.
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
grant all on all tables in schema public to anon, authenticated;

-- What 20261223_owner_home.sql reads that the migrations replayed here do not
-- create: the visit log, the email log, and the columns the counts use.
alter table public.profiles add column if not exists created_at timestamptz not null default now();
alter table public.profiles add column if not exists signup_session_id text;
alter table public.profiles add column if not exists signup_source text;
alter table public.stories add column if not exists metadata jsonb not null default '{}'::jsonb;
create table if not exists public.page_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  session_id text not null,
  user_id uuid,
  path text,
  referrer_host text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  device text,
  country text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.email_events (
  id uuid primary key default gen_random_uuid(),
  email_type text not null,
  user_id uuid,
  delivery_status text not null default 'sent',
  metadata jsonb not null default '{}'::jsonb,
  opened_at timestamptz,
  sent_at timestamptz not null default now()
);

-- What 20261229_app_people.sql touches that the migrations replayed here do not
-- create, and the rule in schema.sql that a profile and what is written in it go
-- with the account.
alter table public.profiles drop constraint if exists profiles_id_fkey;
alter table public.profiles add constraint profiles_id_fkey foreign key (id) references auth.users(id) on delete cascade;
alter table public.stories drop constraint if exists stories_user_id_fkey;
alter table public.stories add constraint stories_user_id_fkey foreign key (user_id) references public.profiles(id) on delete cascade;
-- As it stands live: the log has never let an address go.
alter table public.email_events add column if not exists recipient text not null default 'nobody@example.nz';
create table if not exists public.feedback_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  email text,
  message text not null
);
create table if not exists public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  action text not null,
  target_type text,
  target_id text,
  details jsonb
);
create table if not exists private.access_codes (
  code text primary key,
  target_email text,
  is_active boolean default true
);
