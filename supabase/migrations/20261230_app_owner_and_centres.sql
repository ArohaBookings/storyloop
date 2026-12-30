-- The iPhone app, second part (29 Dec 2026, evening).
--
-- 1. The App Store sells the two centre plans as well as the two for one person.
-- 2. owner_app(): what happens in the app, for the owner's page. Counts only.
-- 3. Nobody gives their own profile another address (30 Dec 2026).
-- 4. private.owner_profiles: a plan from Apple's test shop is never a payer on the owner's pages.
--
-- Run after 20261223_owner_home.sql, 20261225_owner_numbers.sql and 20261229_app_people.sql, and again if one of those is run again.
-- Read-only for everybody but the server. Safe to run twice.

alter table public.app_store_subscriptions drop constraint if exists app_store_subscriptions_plan_check;
alter table public.app_store_subscriptions add constraint app_store_subscriptions_plan_check
  check (plan in ('educator', 'educator_pro', 'centre_starter', 'centre_growth'));

/**
 * phones   wrote a first story with no account yet (each counted once, on the day of its first)
 * stories  saved in the app by real people, and `people` who wrote them
 * joined   accounts made in the app, which gives itself as where they came from
 * plans    live plans from the App Store, the sandbox left out
 * uses     what was used in the last 28 days, by how many real people and phones with no account yet (lib/app/used.ts), thirty at most
 */
create or replace function public.owner_app(p_now timestamptz default now())
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
with real as materialized (select id, created_at, signup_source from public.profiles where not coalesce(is_internal, false)),
phones as (select min(used_at) at from private.allowance_uses where scope = 'app-first-story' group by key_hash),
written as (select s.user_id, s.created_at at from public.stories s join real r on r.id = s.user_id where s.metadata->>'app' = 'ios' and s.created_at <= p_now),
joined as (select created_at at from real where signup_source = 'ios_app' and created_at <= p_now),
plans as (select plan, status, count(*) n from public.app_store_subscriptions where environment = 'Production' and status in ('trialing', 'active', 'grace', 'retry') group by plan, status),
-- By its own page name: the website has events of its own that are called the same.
used as (
  select substr(v.event_type, 5) name, coalesce(v.user_id::text, v.session_id) who from public.page_events v
  where v.path = 'app' and v.metadata->>'app' = 'ios' and v.created_at > p_now - interval '28 days' and v.created_at <= p_now and (v.user_id is null or v.user_id in (select id from real))
),
uses as (select name, count(distinct who) people, count(*) times from used group by name order by 2 desc, 3 desc, 1 limit 30)
select jsonb_build_object(
  'phones', (select jsonb_build_object('d7', count(*) filter (where at > p_now - interval '7 days'), 'd28', count(*) filter (where at > p_now - interval '28 days'), 'ever', count(*)) from phones where at <= p_now),
  'stories', (select jsonb_build_object('d7', count(*) filter (where at > p_now - interval '7 days'), 'd28', count(*) filter (where at > p_now - interval '28 days'), 'ever', count(*)) from written),
  'people', (select jsonb_build_object('d7', count(distinct user_id) filter (where at > p_now - interval '7 days'), 'd28', count(distinct user_id) filter (where at > p_now - interval '28 days'), 'ever', count(distinct user_id)) from written),
  'joined', (select jsonb_build_object('d7', count(*) filter (where at > p_now - interval '7 days'), 'd28', count(*) filter (where at > p_now - interval '28 days'), 'ever', count(*)) from joined),
  'plans', coalesce((select jsonb_agg(jsonb_build_object('plan', plan, 'status', status, 'n', n) order by n desc, plan, status) from plans), '[]'::jsonb),
  'uses', coalesce((select jsonb_agg(jsonb_build_object('e', name, 'people', people, 'times', times) order by people desc, times desc, name) from uses), '[]'::jsonb)
);
$$;

revoke all on function public.owner_app(timestamptz) from public, anon, authenticated;
grant execute on function public.owner_app(timestamptz) to service_role;

-- ---------------------------------------------------------------- 3. the address on a profile
-- The guard of 20261229_app_people.sql with email added, and nothing else changed. Some of what we send and stop goes
-- by this address, so a person could have written somebody else's there. Every write of ours is made by the server
-- (lib/supabase/profiles.ts, lib/auth/prove-address.ts); no page saves it with a person's own key.
create or replace function private.guard_profile_self_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if new.plan is distinct from old.plan
     or new.email is distinct from old.email
     or new.plan_source is distinct from old.plan_source
     or new.subscription_status is distinct from old.subscription_status
     or new.stripe_subscription_id is distinct from old.stripe_subscription_id
     or new.trial_ends_at is distinct from old.trial_ends_at
     or new.current_period_end is distinct from old.current_period_end
     or new.upgraded_at is distinct from old.upgraded_at
     or new.monthly_story_limit_override is distinct from old.monthly_story_limit_override
     or new.applied_access_code is distinct from old.applied_access_code
     or new.is_internal is distinct from old.is_internal
     or new.is_active is distinct from old.is_active
     or new.referral_code is distinct from old.referral_code
     or new.referred_by is distinct from old.referred_by
  then
    raise exception 'Billing and access fields can only be changed by StoryLoop.'
      using errcode = '42501';
  end if;

  if old.stripe_customer_id is not null
     and new.stripe_customer_id is distinct from old.stripe_customer_id then
    raise exception 'The billing customer on an account cannot be changed.'
      using errcode = '42501';
  end if;

  if coalesce(new.stories_this_month, 0) < coalesce(old.stories_this_month, 0)
     or coalesce(new.total_stories, 0) < coalesce(old.total_stories, 0) then
    raise exception 'Story usage can only be reset by StoryLoop.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------- 4. the test shop is not money
-- Apple's reviewers and testers buy in the test shop with the real build, and their plan is a real one on the
-- profile. On the owner's pages they are people like anybody, on the free plan. One real purchase that runs makes
-- them a payer. Only the columns those pages read: one that is missing here stops this migration and not the page.
create or replace view private.owner_profiles as
select p.id, p.email, p.full_name, p.created_at, p.last_seen_at, p.is_internal, p.signup_session_id, p.current_period_end,
  case when t.test then 'free' else p.plan end as plan,
  case when t.test then 'free' else p.subscription_status end as subscription_status
from public.profiles p
cross join lateral (
  select p.plan_source is not distinct from 'apple'
    and exists (select 1 from public.app_store_subscriptions s where s.user_id = p.id and s.environment = 'Sandbox' and s.status in ('trialing', 'active', 'grace', 'retry'))
    and not exists (select 1 from public.app_store_subscriptions s where s.user_id = p.id and s.environment = 'Production' and s.status in ('trialing', 'active', 'grace', 'retry')) as test
) t;
revoke all on private.owner_profiles from public, anon, authenticated;

-- The five that tell who pays read it from there. Their own text stays the one place each of them is written.
do $$
declare
  one text; f regprocedure; words text;
begin
  foreach one in array array['public.owner_money(timestamptz,timestamptz[])', 'public.owner_people(timestamptz)', 'public.owner_centres(timestamptz)', 'public.owner_numbers(timestamptz,integer)', 'public.owner_feed(timestamptz,integer)'] loop
    f := one::regprocedure;
    words := regexp_replace(pg_get_functiondef(f), '\mpublic\.profiles\M', 'private.owner_profiles', 'g');
    if position('private.owner_profiles' in words) = 0 then raise exception '% does not read the profiles any more: look at who pays there', one; end if;
    execute words;
  end loop;
end $$;
