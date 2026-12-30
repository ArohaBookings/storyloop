-- The iPhone app: people and money (29 Dec 2026).
--
-- 1. profiles.plan_source: who takes the money for the plan on a profile. 'apple'
--    while it is an App Store plan, so the site never sends that person to a card
--    page or sells them a second plan. Empty for everybody who has never paid in
--    the app. Nobody can write it for themselves.
-- 2. app_store_subscriptions and app_store_events: what Apple told us. One row for
--    one subscription, for ever, whichever way the news arrived; and one for each
--    message, so a message Apple sends twice counts once.
-- 3. referrals: a colleague who deletes their account no longer takes away the free
--    month somebody earned by inviting them.
-- 4. email_events.recipient: an address may leave the log, as we say it does.
-- 5. forget_person(): everything a deleted account leaves behind that does not go
--    with it by itself, in one step that happens whole or not at all.
--
-- Reached through the service role only. Safe to run twice, and safe before or
-- after the code that uses it.

-- ---------------------------------------------------------------- 1. who takes the money
alter table public.profiles add column if not exists plan_source text check (plan_source in ('stripe', 'apple'));

-- The list of 20260917_protect_profile_billing_fields.sql with plan_source added,
-- and nothing else changed. search_path is pinned here because replacing a function
-- drops the setting 20260923_advisor_hardening.sql gave it.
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

-- ---------------------------------------------------------------- 2. what Apple told us
create table if not exists public.app_store_subscriptions (
  -- Apple's own number for the subscription. It stays the same through every renewal.
  original_transaction_id text primary key,
  -- Outlives the account: somebody who deletes theirs and comes back can restore what they bought.
  user_id uuid references auth.users(id) on delete set null,
  product_id text not null,
  plan text not null check (plan in ('educator', 'educator_pro')),
  status text not null check (status in ('trialing', 'active', 'grace', 'retry', 'expired', 'revoked')),
  -- When the period on this row was bought: news about an older one never overwrites it.
  purchased_at timestamptz,
  expires_at timestamptz,
  grace_expires_at timestamptz,
  auto_renew boolean,
  next_product_id text,
  -- Apple's own testers buy in the Sandbox with the shop version, so it is let in and never counted as money.
  environment text not null check (environment in ('Production', 'Sandbox')),
  storefront text,
  currency text,
  price_milliunits bigint,
  last_transaction_id text,
  -- When Apple signed the newest news on this row: an older message never overwrites a newer one.
  last_signed_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists app_store_subscriptions_user_idx on public.app_store_subscriptions (user_id);

create table if not exists public.app_store_events (
  notification_uuid text primary key,
  original_transaction_id text,
  type text not null,
  subtype text,
  environment text,
  signed_at timestamptz,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error text
);
create index if not exists app_store_events_received_idx on public.app_store_events (received_at desc);

alter table public.app_store_subscriptions enable row level security;
alter table public.app_store_events enable row level security;
revoke all on table public.app_store_subscriptions from anon, authenticated;
revoke all on table public.app_store_events from anon, authenticated;
-- In so many words: Supabase has said it stops giving new tables to the server by itself, and without
-- this right every checkout and every Stripe message that writes a plan would fail.
grant all on table public.app_store_subscriptions, public.app_store_events to service_role;

comment on table public.stripe_webhook_events is
  'Every payment event. Stripe''s own, and since 29 Dec 2026 the App Store''s real ones (event_id starts with apple:), written with the same types, so everything that counts money counts both.';

-- ---------------------------------------------------------------- 3. an earned month outlives the colleague
alter table public.referrals alter column referred_user_id drop not null;
alter table public.referrals drop constraint if exists referrals_referred_user_id_fkey;
alter table public.referrals add constraint referrals_referred_user_id_fkey
  foreign key (referred_user_id) references auth.users(id) on delete set null;

-- ---------------------------------------------------------------- 4. an address that has done its work
-- /data-sheet and /privacy say that a leader's address is deleted as soon as nothing more will be sent to it.
-- leader_emails lets it go. This log did not: the column could not be empty, so every one of those updates
-- failed, and nobody read the answer (found on 30 December 2026). First the column, then the ones already due.
alter table public.email_events alter column recipient drop not null;
update public.email_events e set recipient = null
from public.leader_emails l
where e.metadata->>'send_id' = l.id::text and l.recipient is null and e.recipient is not null;

-- ---------------------------------------------------------------- 5. deleting an account
-- p_proved: Google or Apple says the address is theirs. Joining by email asks for no
-- proof, so somebody could join with another person's address and delete the account
-- to destroy what was sent to its real owner. Without proof, what is still open at
-- that address is left for them: an invitation to a centre, and a code of their own.
create or replace function public.forget_person(p_user_id uuid, p_email text, p_proved boolean)
returns void
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_email text := nullif(lower(btrim(p_email)), '');
begin
  if p_user_id is null then
    raise exception 'forget_person needs a person.';
  end if;

  -- A centre they run closes with them: its members, invitations, answers and shared list of children follow it.
  delete from public.centres where created_by = p_user_id;
  delete from public.centre_invites
  where accepted_by = p_user_id
     or (lower(email) = v_email and (p_proved or accepted_at is not null or revoked_at is not null or expires_at < now()));

  -- Emails to them, and the ones sent in their name, which are filed under the leader's address.
  delete from public.email_events e
  where e.user_id = p_user_id
     or lower(e.recipient) = v_email
     or e.metadata->>'send_id' in (select l.id::text from public.leader_emails l where l.user_id = p_user_id);
  delete from public.feedback_submissions where user_id = p_user_id or lower(email) = v_email;
  delete from public.page_events where user_id = p_user_id or session_id in ('user:' || p_user_id, 'app-' || p_user_id);

  -- Joined on an invitation and never paid: nobody is waiting for that any more.
  delete from public.referrals where referred_user_id = p_user_id and status = 'pending';

  -- The books keep the amounts and lose the name.
  update public.stripe_webhook_events set user_id = null where user_id = p_user_id;
  update public.admin_audit_log set details = details - 'email' where target_id = p_user_id::text and details ? 'email';
  -- Without its address a personal code would open for anybody, so it is closed as well.
  update private.access_codes set target_email = null, is_active = false
  where lower(target_email) = v_email
    and (p_proved or code = (select p.applied_access_code from public.profiles p where p.id = p_user_id));

  -- Made by hand in the live database, so they may not be here.
  if to_regclass('public.reviews') is not null then
    execute 'delete from public.reviews where user_id = $1' using p_user_id;
  end if;
  if to_regclass('public.child_media') is not null then
    execute 'delete from public.child_media where user_id = $1' using p_user_id;
  end if;
end;
$$;

revoke all on function public.forget_person(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.forget_person(uuid, text, boolean) to service_role;
