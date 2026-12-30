-- The owner's home at /admin (23 Dec 2026, switch OWNER_HOME_ON).
--
-- 1. search_snapshots: what Google, Bing and the AI answers said on a day. The
--    site cannot read Search Console or Bing itself, so the daily run saves the
--    numbers through the marketing MCP (record_search_numbers) and the page
--    reads them here. search_snapshot_revisions keeps every row as it was
--    before a change, so a wrong reading can be put back.
-- 2. job_runs: one row per timed job, its last run and whether it worked.
-- 3. owner_*: read-only counts for the page, made here because a select through
--    the API stops at 1,000 rows. Each returns counts, first names and ids:
--    never a note, a story, a child's name or an address.
--
-- What a real visit is comes from the 17 and 22 Nov/Dec 2026 reviews: New
-- Zealand and Australia, a new visit after 30 quiet minutes, our own accounts,
-- scripts, crawlers and bursts left out. On 22 Dec it gave the review's own
-- figures.
--
-- Everything is reached through the service role only. Safe to run twice.

create table if not exists public.search_snapshots (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  engine text not null check (engine in ('google', 'bing', 'ai_answers')),
  country text not null default 'ALL' check (country in ('ALL', 'NZ', 'AU')),
  window_days integer not null default 7 check (window_days in (7, 28)),
  clicks integer check (clicks >= 0),
  impressions integer check (impressions >= 0),
  ctr numeric(7, 5),
  position numeric(6, 2) check (position between 1 and 1000),
  -- Clicks that came through Google's own AI answers; on a Bing row, times Copilot cited us.
  ai_clicks integer check (ai_clicks >= 0),
  -- Clicks on pages for people who pay (educators who write every week, leaders).
  right_clicks integer check (right_clicks >= 0),
  -- AI answers: buying questions asked, and how many named StoryLoop.
  asked integer check (asked between 0 and 200),
  named integer check (named between 0 and 200),
  indexed integer check (indexed >= 0),
  not_indexed integer check (not_indexed >= 0),
  top_pages jsonb not null default '[]'::jsonb,
  top_queries jsonb not null default '[]'::jsonb,
  target_positions jsonb not null default '[]'::jsonb,
  waiting_pages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (day, engine, country, window_days)
);
create index if not exists search_snapshots_latest_idx on public.search_snapshots (engine, country, window_days, day desc);

create table if not exists public.search_snapshot_revisions (
  id uuid primary key default gen_random_uuid(),
  snapshot_id uuid not null,
  reason text not null,
  -- Null when the reading was new: undoing it takes the row away again.
  snapshot jsonb,
  created_at timestamptz not null default now()
);
create index if not exists search_snapshot_revisions_idx on public.search_snapshot_revisions (created_at desc);

create table if not exists public.job_runs (
  job text primary key check (job ~ '^[a-z][a-z0-9-]{1,40}$'),
  first_ran_at timestamptz not null default now(),
  last_ran_at timestamptz not null default now(),
  last_ok boolean not null default true,
  last_ok_at timestamptz,
  last_note text,
  runs integer not null default 1
);

alter table public.search_snapshots enable row level security;
alter table public.search_snapshot_revisions enable row level security;
alter table public.job_runs enable row level security;
revoke all on table public.search_snapshots from anon, authenticated;
revoke all on table public.search_snapshot_revisions from anon, authenticated;
revoke all on table public.job_runs from anon, authenticated;
-- In so many words: Supabase has said it stops giving new tables to the server by itself.
grant all on table public.search_snapshots, public.search_snapshot_revisions, public.job_runs to service_role;

create or replace function public.record_job_run(p_job text, p_ok boolean, p_note text default null)
returns void language sql security definer set search_path = public as $$
  insert into public.job_runs as j (job, last_ran_at, last_ok, last_ok_at, last_note)
  values (p_job, now(), p_ok, case when p_ok then now() end, left(p_note, 200))
  on conflict (job) do update set
    last_ran_at = now(), last_ok = excluded.last_ok, last_note = excluded.last_note, runs = j.runs + 1,
    last_ok_at = coalesce(excluded.last_ok_at, j.last_ok_at);
$$;

-- A first name to greet by, never an address. Used only on the owner's page.
create or replace function public.owner_first_name(p_name text)
returns text language sql immutable set search_path = public as $$
  select case when p_name is null or btrim(p_name) = '' or p_name like '%@%' then 'No name given'
    else left(split_part(btrim(p_name), ' ', 1), 30) end;
$$;

-- ---------------------------------------------------------------- 1. visits
create or replace function public.owner_visits(p_now timestamptz default now(), p_release timestamptz default null)
returns jsonb language sql stable security definer set search_path = public as $$
with lim as (
  -- 56 days, or back to the release if that is longer, and never more than 120.
  select greatest(least(p_now - interval '57 days', coalesce(p_release, p_now) - interval '1 day'), p_now - interval '120 days') since
),
raw as materialized (
  select e.id, e.event_type, e.session_id, split_part(coalesce(e.path, ''), '?', 1) p, e.referrer_host, e.device, e.country, e.metadata m, e.created_at
  from public.page_events e
  where e.created_at >= (select since from lim) and e.created_at < p_now
    and e.session_id is not null
    and coalesce(e.path, '') not like '/api/%' and coalesce(e.device, 'unknown') not in ('server', 'unknown')
),
accounts as materialized (
  select id, created_at, signup_session_id from public.profiles where not coalesce(is_internal, false)
),
-- Browsers that have ever carried an account: ours are left out, and a customer's own later visits are not newcomers.
known as materialized (
  select e.session_id, min(p.created_at) filter (where not coalesce(p.is_internal, false)) since, bool_or(coalesce(p.is_internal, false)) ours
  from public.page_events e join public.profiles p on p.id = e.user_id
  where e.user_id is not null and e.session_id is not null
  group by 1
),
bad as materialized (
  select session_id from raw group by 1
  having bool_or(m->>'auto' = 'true') or bool_or(p like '/admin%')
    or bool_or(event_type = 'page_view' and (m->>'tz' in ('America/Los_Angeles', 'UTC', 'Etc/Unknown') or m->>'browser' = 'other'))
  union select session_id from known where ours
),
seq as (
  select r.*, case when created_at - lag(created_at) over w <= interval '30 minutes' then 0 else 1 end brk
  from raw r window w as (partition by session_id order by created_at, id)
),
ev as (
  select s.*, sum(brk) over (partition by session_id order by created_at, id rows unbounded preceding) n from seq s
),
v0 as materialized (
  select session_id sid, n, min(created_at) t0, max(created_at) t1,
    (array_agg(p order by created_at, id) filter (where event_type in ('page_view', 'signup_view')))[1] lp,
    (array_agg(coalesce(referrer_host, '') order by created_at, id) filter (where event_type in ('page_view', 'signup_view')))[1] rh,
    (array_agg(device order by created_at, id))[1] device,
    (array_agg(country order by created_at, id))[1] country,
    count(*) filter (where event_type = 'page_view') pv,
    coalesce(bool_or(event_type in ('guide_drafter_seen', 'film_play', 'guide_proof_seen', 'like_yours_seen', 'guide_sample_shown',
        'demo_started', 'demo_example_played', 'demo_example_panel', 'transition_demo_started', 'guide_drafter_started')
      or (event_type = 'section_view' and m->>'section' in ('see-it', 'live-demo', 'transition-try', 'transition-example', 'real-example',
        'examples', 'examples-by-age', 'ages'))), false) met,
    coalesce(bool_or(event_type in ('demo_started', 'transition_demo_started', 'guide_drafter_started')), false) tried,
    coalesce(bool_or(event_type = 'signup_view'), false) opened
  from ev group by 1, 2
),
burst as materialized (
  select date_trunc('minute', t0) mi, lp, country, rh, device from v0
  where lp is not null and sid not in (select session_id from bad)
  group by 1, 2, 3, 4, 5 having count(distinct sid) >= 3
),
made as materialized (
  select v.sid, v.n, count(*) acc from v0 v join accounts a on a.signup_session_id = v.sid
    and a.created_at between v.t0 - interval '1 minute' and v.t1 + interval '30 minutes' group by 1, 2
),
vis0 as (
  select v.*, coalesce(made.acc, 0) acc
  from v0 v left join made on made.sid = v.sid and made.n = v.n left join known k on k.session_id = v.sid
  where v.lp is not null and v.country in ('NZ', 'AU') and (k.since is null or k.since >= v.t0 - interval '1 minute')
),
vis as materialized (
  select v.*, case when t0 >= p_now - interval '28 days' then 'now' when t0 >= p_now - interval '56 days' then 'before' end part,
    case when device = 'mobile' then 'phone' else 'computer' end dev
  from vis0 v
  where acc > 0 or (
    sid not in (select session_id from bad)
    and not (pv >= 15 and t1 - t0 < interval '3 minutes')
    and not exists (select 1 from burst b where b.mi = date_trunc('minute', v.t0) and b.lp = v.lp and b.country = v.country and b.rh = v.rh and b.device = v.device))
)
select jsonb_build_object(
  'path', coalesce((select jsonb_agg(q) from (
      select part, dev, country, lp, count(*) visits, count(*) filter (where met) met, count(*) filter (where tried) tried,
        count(*) filter (where opened) opened, sum(acc)::int accounts,
        coalesce(sum(acc) filter (where met), 0)::int met_accounts, coalesce(sum(acc) filter (where tried), 0)::int tried_accounts
      from vis where part is not null group by 1, 2, 3, 4 order by count(*) desc limit 4000) q), '[]'::jsonb),
  'weeks', coalesce((select jsonb_agg(q order by q.week) from (
      select date_trunc('week', t0 at time zone 'Pacific/Auckland')::date week, count(*) visits, count(*) filter (where tried) tried,
        count(*) filter (where opened) opened, sum(acc)::int accounts
      from vis where t0 >= (date_trunc('week', (p_now - interval '49 days') at time zone 'Pacific/Auckland') at time zone 'Pacific/Auckland')
      group by 1) q), '[]'::jsonb),
  'since_release', case when p_release is null then '[]'::jsonb else coalesce((select jsonb_agg(q) from (
      select lp, count(*) visits, count(*) filter (where tried) tried, sum(acc)::int accounts
      from vis where t0 >= p_release group by 1 order by 2 desc limit 400) q), '[]'::jsonb) end
);
$$;

-- ------------------------------------------- 2. after the account: the same path, by person
create or replace function public.owner_account_steps(p_now timestamptz default now())
returns jsonb language sql stable security definer set search_path = public as $$
with people as materialized (
  select id, created_at, signup_session_id from public.profiles where not coalesce(is_internal, false)
),
st as materialized (
  select s.user_id, s.created_at t, row_number() over (partition by s.user_id order by s.created_at, s.id) k,
    case when s.created_at - lag(s.created_at) over (partition by s.user_id order by s.created_at, s.id) <= interval '2 hours' then 0 else 1 end brk
  from public.stories s join people p on p.id = s.user_id
),
sit as materialized (
  select user_id, count(*) c, min(t) t from (select user_id, t, sum(brk) over (partition by user_id order by k) n from st) q where n = 1 group by 1
),
e as materialized (
  select user_id, event_type, created_at, metadata->>'wall' wall from public.page_events
  where event_type in ('wall_shown', 'price_reminder_shown', 'wall_checkout_tap', 'price_reminder_tap', 'checkout_started')
    and created_at < p_now and coalesce(metadata->>'auto', '') <> 'true' and user_id in (select id from people)
),
paid as materialized (
  select w.user_id, min(coalesce(w.stripe_created_at, w.received_at)) t from public.stripe_webhook_events w join people p on p.id = w.user_id
  where w.type = 'invoice.paid' and w.amount > 0 group by 1
),
wrote_statement as materialized (
  select user_id, min(created_at) t from public.page_events where event_type in ('statement_created', 'statement_drafted') and user_id in (select id from people) group by 1
),
hit as (
  select 'story1' step, user_id, t from st where k = 1
  union all select 'used', user_id, min(t) from (select user_id, t from st where k = 1 union all select user_id, t from wrote_statement) q group by 2
  union all select 'story3', user_id, t from st where k = 3
  union all select 'price', user_id, created_at from e where event_type in ('price_reminder_shown', 'price_reminder_tap', 'wall_checkout_tap', 'checkout_started') or (event_type = 'wall_shown' and wall in ('story', 'statement'))
  union all select 'pressed', user_id, created_at from e where event_type in ('wall_checkout_tap', 'price_reminder_tap', 'checkout_started')
  union all select 'paid', user_id, t from paid
),
-- One row a person with everything they did, so where they first landed is looked up once each.
parts as (
  select user_id, array_agg(distinct step || ':' || case when t >= p_now - interval '28 days' then 'now' else 'before' end) did
  from hit where t >= p_now - interval '56 days' and t < p_now group by 1
),
placed as (
  select split_part(d.k, ':', 1) step, split_part(d.k, ':', 2) part, f.device, f.country, f.p lp
  from parts h join public.profiles p on p.id = h.user_id
  left join lateral (
    select device, country, split_part(coalesce(path, ''), '?', 1) p from public.page_events x
    where x.session_id = p.signup_session_id and x.event_type in ('page_view', 'signup_view') order by x.created_at, x.id limit 1
  ) f on true cross join lateral unnest(h.did) d(k)
),
o8 as (
  select count(*) accounts, count(*) filter (where s.t < p.created_at + interval '24 hours' or w.t < p.created_at + interval '24 hours') used
  from people p left join (select user_id, t from st where k = 1) s on s.user_id = p.id left join wrote_statement w on w.user_id = p.id
  where p.created_at > p_now - interval '28 days' and p.created_at < p_now
)
select jsonb_build_object(
  'steps', coalesce((select jsonb_agg(q) from (
      select part, step, case when device is null then null when device = 'mobile' then 'phone' else 'computer' end dev, country, lp, count(*) n
      from placed group by 1, 2, 3, 4, 5 limit 3000) q), '[]'::jsonb),
  -- How often a person who got this far has ever gone on to pay: what one more of them is worth.
  'ever', jsonb_build_object(
    'accounts', (select count(*) from people), 'paid', (select count(*) from paid),
    'writers', (select count(*) from st where k = 1), 'writers_paid', (select count(*) from st where k = 1 and user_id in (select user_id from paid)),
    'three', (select count(*) from st where k = 3), 'three_paid', (select count(*) from st where k = 3 and user_id in (select user_id from paid)),
    'price', (select count(distinct user_id) from hit where step = 'price'), 'price_paid', (select count(distinct user_id) from hit where step = 'price' and user_id in (select user_id from paid))),
  'used_in_a_day', (select jsonb_build_object('accounts', accounts, 'used', used) from o8),
  'first_sitting', (select jsonb_build_object('writers', count(*), 'two', count(*) filter (where c >= 2), 'three', count(*) filter (where c >= 3)) from sit where t > p_now - interval '28 days' and t < p_now),
  'wall', (select jsonb_build_object('met', count(distinct user_id) filter (where event_type = 'wall_shown' and wall in ('story', 'statement')),
      'pressed', count(distinct user_id) filter (where event_type in ('wall_checkout_tap', 'price_reminder_tap')),
      'opened', count(distinct user_id) filter (where event_type = 'checkout_started')) from e where created_at >= p_now - interval '28 days')
);
$$;

-- ---------------------------------------------------------------- 3. money
create or replace function public.owner_money(p_now timestamptz default now(), p_marks timestamptz[] default '{}')
returns jsonb language sql stable security definer set search_path = public as $$
with real as materialized (select * from public.profiles where not coalesce(is_internal, false)),
pay as materialized (
  select w.user_id, coalesce(w.stripe_created_at, w.received_at) t, w.amount, lower(coalesce(w.currency, 'nzd')) currency
  from public.stripe_webhook_events w join real p on p.id = w.user_id
  where w.type = 'invoice.paid' and w.amount > 0 and coalesce(w.stripe_created_at, w.received_at) < p_now
),
fail as materialized (
  -- to_jsonb: the reason column arrives with the build that stores it (stripe_webhook_events.decline_reason); without it the reason is empty.
  select w.user_id, coalesce(w.stripe_created_at, w.received_at) t,
    coalesce(to_jsonb(w)->>'decline_reason', to_jsonb(w)->>'decline_code', to_jsonb(w)->>'failure_reason') reason
  from public.stripe_webhook_events w join real p on p.id = w.user_id
  where w.type = 'invoice.payment_failed' and coalesce(w.stripe_created_at, w.received_at) between p_now - interval '30 days' and p_now
),
-- Money handed back. The event's own amount is the whole charge; what went back is in its summary ("Refunded NZ$21.00", lib/stripe-events.ts).
refund as (
  select lower(coalesce(w.currency, 'nzd')) currency, sum(replace(substring(w.summary from '^Refunded [^0-9]*([0-9.,]+)'), ',', '')::numeric * 100)::integer total
  from public.stripe_webhook_events w join real p on p.id = w.user_id
  where w.type = 'charge.refunded' and w.summary ~ '^Refunded [^0-9]*[0-9]' and coalesce(w.stripe_created_at, w.received_at) > p_now - interval '30 days' and coalesce(w.stripe_created_at, w.received_at) < p_now
  group by 1
),
-- Has booked their cancellation and not changed their mind or started again since: they pay until it ends and do not renew.
leaving as (
  select user_id from (select distinct on (w.user_id) w.user_id, w.summary from public.stripe_webhook_events w
    where (w.type = 'customer.subscription.created' or (w.type = 'customer.subscription.updated' and w.summary ~ '^(Cancelled |Changed their mind)')) and w.user_id is not null and coalesce(w.stripe_created_at, w.received_at) < p_now
    order by w.user_id, coalesce(w.stripe_created_at, w.received_at) desc) q where q.summary like 'Cancelled %'
),
ended as (
  select w.user_id, max(coalesce(w.stripe_created_at, w.received_at)) t
  from public.stripe_webhook_events w where w.type = 'customer.subscription.deleted' and w.user_id is not null group by 1
),
payers as materialized (
  select p.id, p.full_name, p.plan, p.subscription_status, p.current_period_end, l.amount, l.currency
  from real p left join lateral (select amount, currency from pay where pay.user_id = p.id order by t desc limit 1) l on true
  where p.plan <> 'free' and p.subscription_status in ('active', 'past_due')
),
firsts as materialized (select user_id, min(t) t, max(t) last_t from pay group by 1),
-- Paid once, not paying now: gone on the day the subscription ended, or a month after the last payment.
lost as materialized (
  select f.user_id, coalesce(e.t, f.last_t + interval '1 month') t
  from firsts f left join ended e on e.user_id = f.user_id
  where not exists (select 1 from real p where p.id = f.user_id and p.plan <> 'free' and p.subscription_status in ('active', 'past_due', 'trialing', 'paused', 'payment_required', 'unpaid'))
),
-- When each payer last wrote (a story or a statement; statement_drafted is one written from a child's saved stories) and was last here at all. profiles.last_seen_at is written by one
-- request only (/api/me), so a signed-in page view counts too. Quiet: none of them for 21 days.
-- Grouped, not looked up one payer at a time: page_events has no index by person.
seen as materialized (
  select user_id, max(created_at) filter (where event_type in ('statement_created', 'statement_drafted')) statement, max(created_at) filter (where event_type = 'page_view') view
  from public.page_events where user_id in (select id from payers) and created_at < p_now and event_type in ('statement_created', 'statement_drafted', 'page_view') group by 1
),
last_story as materialized (select user_id, max(created_at) t from public.stories where created_at < p_now group by 1),
here as materialized (
  select p.id, s.t last_story, greatest(s.t, e.statement) last_wrote, greatest(s.t, e.statement, e.view, p.last_seen_at) last_here
  from real p join payers on payers.id = p.id left join last_story s on s.user_id = p.id left join seen e on e.user_id = p.id
),
marks as (
  select distinct d from (
    select generate_series(greatest((select min(t) from pay) + interval '35 days', p_now - interval '364 days'), p_now, interval '7 days') d
    union all select p_now - interval '1 month' union all select unnest(p_marks)) q
  where d is not null and d <= p_now and d >= (select min(t) from pay) + interval '35 days'
),
history as (
  -- Somebody counts from the day they pay until they leave, or 35 days after their last payment.
  select m.d, count(x.user_id) payers, coalesce(sum(x.amount) filter (where x.currency = 'nzd'), 0) nzd, coalesce(sum(x.amount) filter (where x.currency = 'aud'), 0) aud
  from marks m left join lateral (
    select distinct on (pay.user_id) pay.user_id, pay.amount, pay.currency from pay
    where pay.t <= m.d and pay.t > m.d - interval '35 days' and not exists (select 1 from lost where lost.user_id = pay.user_id and lost.t <= m.d) order by pay.user_id, pay.t desc) x on true
  group by m.d
)
select jsonb_build_object(
  'log_start', (select min(t) from pay),
  'payers', (select count(*) from payers), 'writing_30', (select count(*) from here where last_wrote > p_now - interval '30 days'), 'never_charged', (select count(*) from payers where amount is null),
  'nzd', (select coalesce(sum(amount), 0) from payers where currency = 'nzd'), 'aud', (select coalesce(sum(amount), 0) from payers where currency = 'aud'),
  'teams', (select count(*) from payers where plan like 'centre%'),
  'history', coalesce((select jsonb_agg(h order by h.d) from history h), '[]'::jsonb),
  'collected', coalesce((select jsonb_agg(q) from (
      select currency, coalesce(p.charges, 0) charges, coalesce(p.total, 0) - coalesce(r.total, 0) total, coalesce(r.total, 0) refunded
      from (select currency, count(*) charges, sum(amount) total from pay where t > p_now - interval '30 days' group by 1) p full join refund r using (currency)) q), '[]'::jsonb),
  'first_payments', (select jsonb_build_object('d28', count(*) filter (where t > p_now - interval '28 days'), 'd30', count(*) filter (where t > p_now - interval '30 days'),
      'd56', count(*) filter (where t > p_now - interval '56 days'), 'd60', count(*) filter (where t > p_now - interval '60 days')) from firsts),
  'new', coalesce((select jsonb_agg(q) from (select f.user_id id, public.owner_first_name(p.full_name) name, f.t at from firsts f join real p on p.id = f.user_id
      where f.t > p_now - interval '28 days' order by f.t desc limit 20) q), '[]'::jsonb),
  'lost_counts', (select jsonb_build_object('d28', count(*) filter (where t > p_now - interval '28 days'), 'd56', count(*) filter (where t > p_now - interval '56 days')) from lost where t <= p_now),
  'lost', coalesce((select jsonb_agg(q) from (select l.user_id id, public.owner_first_name(p.full_name) name, l.t at from lost l join real p on p.id = l.user_id
      where l.t between p_now - interval '28 days' and p_now order by l.t desc limit 20) q), '[]'::jsonb),
  'renewals', coalesce((select jsonb_agg(q) from (
      select p.id, public.owner_first_name(p.full_name) name, p.plan, p.current_period_end at, p.amount, p.currency, h.last_story, h.last_wrote, h.last_here,
        coalesce(h.last_here, '-infinity') < p_now - interval '21 days' quiet
      from payers p left join here h on h.id = p.id
      where p.subscription_status = 'active' and p.id not in (select user_id from leaving) and p.current_period_end between p_now and p_now + interval '14 days' order by p.current_period_end limit 60) q), '[]'::jsonb),
  'renewals_7', (select jsonb_build_object('due', count(*), 'quiet', count(*) filter (where coalesce(h.last_here, '-infinity') < p_now - interval '21 days'))
      from real p left join here h on h.id = p.id where p.subscription_status = 'active' and p.id not in (select user_id from leaving) and p.current_period_end between p_now and p_now + interval '7 days'),
  'refused', jsonb_build_object('people', (select count(distinct user_id) from fail), 'tries', (select count(*) from fail),
      'unpaid', (select count(*) from real where subscription_status in ('past_due', 'unpaid', 'payment_required')),
      'list', coalesce((select jsonb_agg(q) from (
        select f.user_id id, public.owner_first_name(p.full_name) name, count(*) tries, max(f.t) at,
          (array_agg(f.reason order by f.t desc) filter (where f.reason is not null))[1] reason, p.subscription_status in ('past_due', 'unpaid', 'payment_required') unpaid,
          (select max(pay.t) from pay where pay.user_id = f.user_id) > max(f.t) collected
        from fail f join real p on p.id = f.user_id group by f.user_id, p.full_name, p.subscription_status order by 6 desc, max(f.t) desc limit 40) q), '[]'::jsonb),
      'unpaid_list', coalesce((select jsonb_agg(q) from (
        select p.id, public.owner_first_name(p.full_name) name, p.plan, p.subscription_status status, l.amount, l.currency
        from real p left join lateral (select amount, currency from pay where pay.user_id = p.id order by t desc limit 1) l on true
        where p.subscription_status in ('past_due', 'unpaid', 'payment_required') order by l.amount desc nulls last, p.id limit 40) q), '[]'::jsonb))
);
$$;

-- ---------------------------------------------------------------- 4. people
create or replace function public.owner_people(p_now timestamptz default now())
returns jsonb language sql stable security definer set search_path = public as $$
with real as materialized (select * from public.profiles where not coalesce(is_internal, false)),
paid as materialized (
  select w.user_id, min(coalesce(w.stripe_created_at, w.received_at)) t from public.stripe_webhook_events w where w.type = 'invoice.paid' and w.amount > 0 and w.user_id is not null group by 1
),
st as materialized (
  select user_id, count(*) n, max(created_at) last, count(*) filter (where created_at > p_now - interval '30 days') n30
  from public.stories where created_at < p_now group by 1
),
payers as materialized (
  select p.id, p.full_name, p.plan, p.subscription_status, p.created_at, p.current_period_end, p.last_seen_at, paid.t first_paid, coalesce(st.n, 0) n, st.last, coalesce(st.n30, 0) n30
  from real p left join st on st.user_id = p.id left join paid on paid.user_id = p.id
  where p.plan <> 'free' and p.subscription_status in ('active', 'past_due')
  order by st.last desc nulls last, p.id limit 200
),
-- As in owner_money: a statement is writing, and a signed-in page view is being here.
seen as materialized (
  select user_id, max(created_at) filter (where event_type in ('statement_created', 'statement_drafted')) statement, max(created_at) filter (where event_type = 'page_view') view
  from public.page_events where user_id in (select id from payers) and created_at < p_now and event_type in ('statement_created', 'statement_drafted', 'page_view') group by 1
),
uses as (
  select user_id, jsonb_object_agg(k, n) u from (
    select s.user_id, 'by_' || coalesce(nullif(s.metadata->>'inputMethod', ''), 'typed') k, count(*) n
    from public.stories s where s.user_id in (select id from payers) and s.created_at > p_now - interval '60 days' and s.created_at < p_now group by 1, 2
    union all
    select e.user_id, case e.event_type when 'statement_drafted' then 'statement_created' else e.event_type end, count(*) from public.page_events e where e.user_id in (select id from payers) and e.created_at > p_now - interval '60 days' and e.created_at < p_now
      and e.event_type in ('statement_created', 'statement_drafted', 'room_started', 'child_thread_used', 'family_link_made', 'leader_check_sent', 'copy_pack_copied', 'stories_downloaded', 'writing_day_set', 'whos_next_tap') group by 1, 2
  ) q group by 1
),
free as materialized (
  select p.id, p.full_name, p.created_at, st.n, st.last, st.n30 from real p join st on st.user_id = p.id
  where p.plan = 'free' and coalesce(p.subscription_status, '') not in ('active', 'past_due', 'trialing', 'paused', 'admin_override')
),
full_months as (
  select user_id, count(*) months, max(mo) latest from (
    select s.user_id, date_trunc('month', s.created_at at time zone 'Pacific/Auckland') mo from public.stories s join free f on f.id = s.user_id
    where s.created_at < p_now group by 1, 2 having count(*) >= 3) q group by 1
),
price as materialized (
  select user_id, max(created_at) seen,
    max(created_at) filter (where event_type in ('wall_checkout_tap', 'price_reminder_tap', 'checkout_started')) pressed
  from public.page_events where event_type in ('wall_shown', 'price_reminder_shown', 'wall_checkout_tap', 'price_reminder_tap', 'checkout_started')
    and created_at > p_now - interval '60 days' and created_at < p_now and user_id is not null
    and coalesce(metadata->>'auto', '') <> 'true' and (event_type <> 'wall_shown' or metadata->>'wall' in ('story', 'statement'))
  group by 1
),
likely as (
  select f.id, public.owner_first_name(f.full_name) name, f.n stories, f.last last_story, f.created_at joined, pr.seen price_seen, pr.pressed, coalesce(m.months, 0) full_months
  from free f left join price pr on pr.user_id = f.id left join full_months m on m.user_id = f.id
  where f.last > p_now - interval '28 days' and f.n >= 2
  order by (pr.pressed is not null) desc, coalesce(m.months, 0) desc, (pr.seen is not null) desc, f.n desc, f.id limit 25
)
select jsonb_build_object(
  'payers', coalesce((select jsonb_agg(q) from (
      select p.id, public.owner_first_name(p.full_name) name, p.plan, p.subscription_status status, p.created_at joined, p.first_paid, p.current_period_end renews, p.last_seen_at last_seen,
        p.n stories, p.n30 stories_30, p.last last_story,
        greatest(p.last, e.statement) last_wrote, greatest(p.last, e.statement, e.view, p.last_seen_at) last_here, coalesce(u.u, '{}'::jsonb) uses
      from payers p left join uses u on u.user_id = p.id left join seen e on e.user_id = p.id order by p.last desc nulls last, p.id) q), '[]'::jsonb),
  'payers_total', (select count(*) from real where subscription_status = 'active'),
  'payers_wrote_14', (select count(*) from real p join st on st.user_id = p.id where p.subscription_status = 'active' and st.last > p_now - interval '14 days'),
  'signups', (select jsonb_build_object('d7', count(*) filter (where created_at > p_now - interval '7 days'), 'prev7', count(*) filter (where created_at <= p_now - interval '7 days'),
      'd7_wrote', count(*) filter (where created_at > p_now - interval '7 days' and exists (select 1 from st where st.user_id = real.id)))
      from real where created_at > p_now - interval '14 days' and created_at < p_now),
  'likely', coalesce((select jsonb_agg(l) from likely l), '[]'::jsonb),
  -- O12: free, never paid, used all three stories in two or more months, still active.
  'regular_free', (select count(*) from full_months m where m.months >= 2 and m.latest >= date_trunc('month', p_now - interval '60 days') and not exists (select 1 from paid where paid.user_id = m.user_id)),
  'price_today', coalesce((select jsonb_agg(q) from (
      select f.id, public.owner_first_name(f.full_name) name, pr.seen at, pr.pressed is not null and pr.pressed > p_now - interval '24 hours' pressed, f.n stories
      from price pr join free f on f.id = pr.user_id where pr.seen > p_now - interval '24 hours' order by 4 desc, f.n desc, f.id limit 10) q), '[]'::jsonb),
  'stopped_at_two', coalesce((select jsonb_agg(q) from (
      select f.id, public.owner_first_name(f.full_name) name, f.last at from free f
      where f.n = 2 and f.created_at > p_now - interval '30 days' and f.last between p_now - interval '10 days' and p_now - interval '2 days' order by f.last desc, f.id limit 10) q), '[]'::jsonb)
);
$$;

-- ---------------------------------------------------------------- 5. the new features
create or replace function public.owner_features(p_events text[], p_now timestamptz default now())
returns jsonb language sql stable security definer set search_path = public as $$
with ours as materialized (select id from public.profiles where coalesce(is_internal, false)),
e as materialized (
  select x.event_type, x.user_id, x.session_id, coalesce(x.user_id::text, x.session_id) who, x.metadata m, x.created_at t
  from public.page_events x
  where x.event_type = any (p_events[1:80]) and x.created_at < p_now
    and coalesce(x.metadata->>'auto', '') <> 'true' and (x.user_id is null or x.user_id not in (select id from ours))
),
rel as (select min(t) t from e),
st as materialized (
  select s.user_id, s.created_at t, row_number() over w k, case when s.created_at - lag(s.created_at) over w <= interval '2 hours' then 0 else 1 end brk
  from public.stories s join public.profiles p on p.id = s.user_id where not coalesce(p.is_internal, false) and s.created_at < p_now
  window w as (partition by s.user_id order by s.created_at, s.id)
),
writers as (
  select q.user_id, min(q.t) t, count(*) filter (where q.n = 1) sitting, count(*) total
  from (select user_id, t, sum(brk) over (partition by user_id order by k) n from st) q group by 1
),
limits as (
  select e.session_id, min(e.t) t from e where e.event_type = 'free_statement_limit' and e.session_id is not null group by 1 order by 2 limit 60
),
days as (
  -- The first chosen weekday after they chose it, and whether they wrote on it or in the two days after.
  select user_id, t, ((t at time zone 'Pacific/Auckland')::date
      + (((array_position(array['mon','tue','wed','thu','fri','sat','sun'], m->>'day') - extract(isodow from (t at time zone 'Pacific/Auckland'))::int + 6) % 7) + 1)) first_day
  from (select distinct on (user_id) user_id, t, m from e where event_type = 'writing_day_set' and user_id is not null order by user_id, t) q
),
monday as (
  select count(*) sent, count(*) filter (where opened_at is not null) opened from public.email_events
  where email_type like 'leader_monday%' and delivery_status = 'sent' and sent_at < p_now
)
select jsonb_build_object(
  'release', (select t from rel),
  'events', coalesce((select jsonb_agg(q) from (select event_type e, min(t) first, count(distinct who) people, count(distinct who) filter (where t > p_now - interval '28 days') people_28, count(*) times
      from e group by 1) q), '[]'::jsonb),
  'writers', coalesce((select jsonb_agg(q order by q.t) from (select t, sitting, total from writers where t >= (select t from rel) order by t limit 60) q), '[]'::jsonb),
  'room_two', (select count(*) from (select who from e where event_type = 'room_story_done' group by who having count(*) >= 2) q),
  'thread_twice', (select count(*) from (select who from e where event_type = 'child_thread_used' group by who having count(*) >= 2) q),
  'limits', coalesce((select jsonb_agg(exists (select 1 from public.profiles p where p.signup_session_id = l.session_id and p.created_at > l.t - interval '1 minute' and not coalesce(p.is_internal, false)) order by l.t) from limits l), '[]'::jsonb),
  'printables', (select count(distinct x.session_id) from public.page_events x where x.event_type = 'printable_download' and x.created_at >= (select t from rel) and x.created_at < p_now and coalesce(x.metadata->>'auto', '') <> 'true'),
  'writing_days', coalesce((select jsonb_agg(jsonb_build_object('due', p_now >= ((d.first_day + 3)::timestamp at time zone 'Pacific/Auckland'),
      'wrote', exists (select 1 from st where st.user_id = d.user_id and st.t >= (d.first_day::timestamp at time zone 'Pacific/Auckland') and st.t < ((d.first_day + 3)::timestamp at time zone 'Pacific/Auckland'))) order by d.t) from days d), '[]'::jsonb),
  'monday', (select to_jsonb(monday) from monday),
  'visit', (select jsonb_build_object('times', count(*), 'people', count(distinct who)) from e where event_type = 'room_started' and m->>'place' = 'visit' and t > p_now - interval '14 days'),
  'team_three', (select count(*) from public.centres c join public.profiles o on o.id = c.created_by where not coalesce(o.is_internal, false) and c.created_at >= (select t from rel)
      and (select count(*) from public.centre_members cm where cm.centre_id = c.id and cm.user_id <> c.created_by and cm.joined_at < c.created_at + interval '7 days') >= 3)
);
$$;

-- ---------------------------------------------------------------- 6. centres
create or replace function public.owner_centres(p_now timestamptz default now())
returns jsonb language sql stable security definer set search_path = public as $$
with ours as materialized (select id from public.profiles where coalesce(is_internal, false)),
sets as materialized (
  select l.id, l.created_at, l.opened_at, l.user_id, (select max(i.decided_at) from public.leader_set_items i where i.set_id = l.id) answered_at
  from public.leader_sets l where l.user_id not in (select id from ours) and l.created_at < p_now
),
teams as materialized (
  select c.id, c.created_at, c.start_code, c.created_by, p.full_name, p.plan, p.subscription_status,
    (select count(*) from public.centre_invites i where i.centre_id = c.id and i.revoked_at is null) invited,
    (select count(*) from public.centre_members m where m.centre_id = c.id and m.status = 'active' and m.user_id <> c.created_by) joined,
    (select max(m.joined_at) from public.centre_members m where m.centre_id = c.id) last_join,
    (select count(*) from public.stories s join public.centre_members m on m.user_id = s.user_id and m.centre_id = c.id and m.status = 'active' where s.created_at >= c.created_at and s.created_at < p_now and m.user_id <> c.created_by) written,
    (select count(*) from public.centre_story_reviews r where r.centre_id = c.id) checked
  from public.centres c join public.profiles p on p.id = c.created_by
  where not coalesce(p.is_internal, false) and c.created_at < p_now
  order by c.created_at desc limit 60
)
select jsonb_build_object(
  'teams_total', (select count(*) from public.centres c join public.profiles p on p.id = c.created_by where not coalesce(p.is_internal, false) and c.created_at < p_now),
  'members', (select count(*) from public.centre_members m join public.centres c on c.id = m.centre_id join public.profiles p on p.id = c.created_by where not coalesce(p.is_internal, false) and m.status = 'active'),
  'teams', coalesce((select jsonb_agg(q) from (select id, public.owner_first_name(full_name) name, created_by owner_id, created_at, start_code, plan, subscription_status status, invited, joined, last_join, written, checked from teams order by created_at desc) q), '[]'::jsonb),
  'links', coalesce((select jsonb_agg(q) from (
      select coalesce(nullif(metadata->>'from', ''), 'no code') code, count(distinct coalesce(user_id::text, session_id)) people, max(created_at) last
      from public.page_events where event_type = 'team_kit_opened' and created_at < p_now and coalesce(metadata->>'auto', '') <> 'true' and (user_id is null or user_id not in (select id from ours))
      group by 1 order by 2 desc, 1 limit 40) q), '[]'::jsonb),
  'sent', (select jsonb_build_object('all', count(*), 'd28', count(*) filter (where created_at > p_now - interval '28 days'),
      'opened', count(opened_at), 'opened_28', count(*) filter (where opened_at > p_now - interval '28 days'),
      'answered', count(answered_at), 'answered_28', count(*) filter (where answered_at > p_now - interval '28 days')) from sets),
  'opened_now', coalesce((select jsonb_agg(q) from (
      select s.user_id id, public.owner_first_name(p.full_name) name, s.opened_at at, s.answered_at from sets s join public.profiles p on p.id = s.user_id
      where greatest(s.opened_at, s.answered_at) between p_now - interval '3 days' and p_now order by greatest(s.opened_at, s.answered_at) desc limit 10) q), '[]'::jsonb)
);
$$;

-- ---------------------------------------------------------------- 7. health
create or replace function public.owner_health(p_now timestamptz default now())
returns jsonb language sql stable security definer set search_path = public as $$
with ours as materialized (select id from public.profiles where coalesce(is_internal, false)),
e as materialized (
  select event_type, coalesce(user_id::text, session_id) who, session_id, path, device, metadata m, created_at from public.page_events
  where created_at > p_now - interval '7 days' and created_at < p_now and coalesce(metadata->>'auto', '') <> 'true' and (user_id is null or user_id not in (select id from ours))
    and event_type in ('app_story_error', 'app_statement_error', 'transition_demo_error', 'demo_error', 'signup_error', 'oauth_error', 'js_error', 'signup_bot_check_failed',
      'story_failed', 'story_fallback', 'story_created', 'page_exit')
),
lcp as (
  select device, (m->'vitals'->>'lcp')::numeric v from e
  where event_type = 'page_exit' and jsonb_typeof(m->'vitals'->'lcp') = 'number' and (m->'vitals'->>'lcp')::numeric between 1 and 60000
)
select jsonb_build_object(
  -- O11: real errors people met; free limits and empty boxes are not errors.
  'errors', coalesce((select jsonb_agg(q) from (
      select event_type kind, left(coalesce(m->>'code', m->>'stage', m->>'message', m->>'status', 'no code'), 80) what, count(distinct session_id) people, max(created_at) last
      from e where event_type in ('app_story_error', 'app_statement_error', 'transition_demo_error', 'demo_error', 'signup_error', 'oauth_error', 'js_error', 'signup_bot_check_failed')
        and coalesce(m->>'code', '') not in ('free_limit', 'free_used', 'limit', 'missing_name', 'missing_email', 'email_typo') and coalesce(m->>'limit', '') <> 'true'
      group by 1, 2 order by 3 desc, 1, 2 limit 20) q), '[]'::jsonb),
  'writer', jsonb_build_object('written', (select count(*) from e where event_type = 'story_created'),
      'failed', (select count(*) from e where event_type in ('story_failed', 'story_fallback')),
      'failed_24h', coalesce((select jsonb_agg(q) from (select coalesce(m->>'reason', 'unknown') reason, count(*) n from e
        where event_type in ('story_failed', 'story_fallback') and created_at > p_now - interval '24 hours' group by 1) q), '[]'::jsonb),
      'last_failed', (select max(created_at) from e where event_type in ('story_failed', 'story_fallback'))),
  'jobs', coalesce((select jsonb_agg(j order by j.job) from public.job_runs j), '[]'::jsonb),
  'emails', (select jsonb_build_object('sent', count(*) filter (where delivery_status = 'sent'), 'failed', count(*) filter (where delivery_status = 'failed'),
      'no_key', count(*) filter (where delivery_status = 'skipped_unconfigured'),
      'delivered', count(*) filter (where delivery_status = 'sent' and metadata->>'provider_status' in ('delivered', 'opened', 'clicked')),
      'opened', count(*) filter (where delivery_status = 'sent' and opened_at is not null),
      'bounced', count(*) filter (where delivery_status = 'sent' and metadata->>'provider_status' in ('bounced', 'complained')))
      from public.email_events where sent_at > p_now - interval '7 days' and sent_at < p_now),
  'speed', coalesce((select jsonb_agg(q) from (select case when device = 'mobile' then 'phone' else 'computer' end dev, count(*) loads,
      round(percentile_cont(0.75) within group (order by v)) p75, count(*) filter (where v > 4000) slow from lcp group by 1 order by 1) q), '[]'::jsonb),
  'payments', (select jsonb_build_object('failed', count(*) filter (where status = 'failed'),
      'stuck', (select count(*) from public.stripe_webhook_events where status = 'processing' and received_at < p_now - interval '15 minutes')) from public.stripe_webhook_events
      where received_at > p_now - interval '7 days' and received_at < p_now)
);
$$;

do $$
declare f text;
begin
  foreach f in array array['record_job_run(text, boolean, text)', 'owner_first_name(text)', 'owner_visits(timestamptz, timestamptz)', 'owner_account_steps(timestamptz)',
    'owner_money(timestamptz, timestamptz[])', 'owner_people(timestamptz)', 'owner_features(text[], timestamptz)', 'owner_centres(timestamptz)', 'owner_health(timestamptz)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
