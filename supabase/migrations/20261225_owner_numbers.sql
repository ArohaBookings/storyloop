-- The owner's numbers (23 December 2026). Leo: the new dashboard looks good, and he wants it far richer in data.
-- 1. owner_real_visits: what counts as a real visit, written once. The path on Today (owner_visits, 20261223_owner_home.sql)
--    now reads it too, so two pages can never disagree about how many people came.
-- 2. owner_numbers: week by week, sources, first pages, when and how people write, who stays, places, what they use.
-- 3. owner_feed: the last things that happened.
-- Counts, educators' first names and ids only: no note, no story, no child's name, no address. Service role only.
-- Safe to run twice.

-- ---------------------------------------------------------------- 1. a real visit
create or replace function public.owner_real_visits(p_since timestamptz, p_now timestamptz default now())
returns table (sid text, n bigint, t0 timestamptz, t1 timestamptz, lp text, rh text, us text, um text, tz text, device text, country text,
  pv bigint, met boolean, tried boolean, opened boolean, acc integer)
language sql stable security definer set search_path = public as $$
with raw as materialized (
  select e.id, e.event_type, e.session_id, split_part(coalesce(e.path, ''), '?', 1) p, e.referrer_host, e.utm_source, e.utm_medium, e.device, e.country, e.metadata m, e.created_at
  from public.page_events e
  where e.created_at >= p_since and e.created_at < p_now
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
  select session_id sid, ev.n, min(created_at) t0, max(created_at) t1,
    (array_agg(p order by created_at, id) filter (where event_type in ('page_view', 'signup_view')))[1] lp,
    (array_agg(coalesce(referrer_host, '') order by created_at, id) filter (where event_type in ('page_view', 'signup_view')))[1] rh,
    (array_agg(coalesce(utm_source, '') order by created_at, id) filter (where event_type in ('page_view', 'signup_view')))[1] us,
    (array_agg(coalesce(utm_medium, '') order by created_at, id) filter (where event_type in ('page_view', 'signup_view')))[1] um,
    (array_agg(m->>'tz' order by created_at, id) filter (where m->>'tz' is not null))[1] tz,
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
  select date_trunc('minute', v0.t0) mi, v0.lp, v0.country, v0.rh, v0.device from v0
  where v0.lp is not null and v0.sid not in (select session_id from bad)
  group by 1, 2, 3, 4, 5 having count(distinct v0.sid) >= 3
),
made as materialized (
  select v.sid, v.n, count(*) acc from v0 v join accounts a on a.signup_session_id = v.sid
    and a.created_at between v.t0 - interval '1 minute' and v.t1 + interval '30 minutes' group by 1, 2
),
vis0 as (
  select v.*, coalesce(made.acc, 0) acc
  from v0 v left join made on made.sid = v.sid and made.n = v.n left join known k on k.session_id = v.sid
  where v.lp is not null and v.country in ('NZ', 'AU') and (k.since is null or k.since >= v.t0 - interval '1 minute')
)
select v.sid, v.n::bigint, v.t0, v.t1, v.lp, v.rh, v.us, v.um, v.tz, v.device, v.country, v.pv, v.met, v.tried, v.opened, v.acc::integer
from vis0 v
where v.acc > 0 or (
  v.sid not in (select session_id from bad)
  and not (v.pv >= 15 and v.t1 - v.t0 < interval '3 minutes')
  and not exists (select 1 from burst b where b.mi = date_trunc('minute', v.t0) and b.lp = v.lp and b.country = v.country and b.rh = v.rh and b.device = v.device)
);
$$;

-- The path on Today, word for word what it was, from the one definition above.
create or replace function public.owner_visits(p_now timestamptz default now(), p_release timestamptz default null)
returns jsonb language sql stable security definer set search_path = public as $$
with lim as (
  -- 56 days, or back to the release if that is longer, and never more than 120.
  select greatest(least(p_now - interval '57 days', coalesce(p_release, p_now) - interval '1 day'), p_now - interval '120 days') since
),
vis as materialized (
  select v.*, case when t0 >= p_now - interval '28 days' then 'now' when t0 >= p_now - interval '56 days' then 'before' end part,
    case when device = 'mobile' then 'phone' else 'computer' end dev
  from public.owner_real_visits((select since from lim), p_now) v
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

-- ---------------------------------------------------------------- 2. the numbers page
create or replace function public.owner_numbers(p_now timestamptz default now(), p_weeks integer default 12)
returns jsonb language sql stable security definer set search_path = public as $$
with lim as (
  -- Weeks start on Monday, New Zealand time. The first is `since`, the last is this week so far.
  select n, l this_week, (l - make_interval(weeks => n - 1)) at time zone 'Pacific/Auckland' since,
    least((l - make_interval(weeks => n - 1)) at time zone 'Pacific/Auckland', p_now - interval '56 days') from_
  from (select least(greatest(coalesce(p_weeks, 12), 2), 52) n, date_trunc('week', p_now at time zone 'Pacific/Auckland') l) q
),
weeks as materialized (
  select l::date week, l at time zone 'Pacific/Auckland' a, least((l + interval '7 days') at time zone 'Pacific/Auckland', p_now) b
  from lim, generate_series(lim.this_week - make_interval(weeks => lim.n - 1), lim.this_week, interval '7 days') l
  -- Last week, up to this same hour: what this week so far is fairly held against.
  union all select null, (this_week - interval '7 days') at time zone 'Pacific/Auckland', ((p_now at time zone 'Pacific/Auckland') - interval '7 days') at time zone 'Pacific/Auckland' from lim
),
people as materialized (
  select id, created_at, signup_session_id, plan <> 'free' and subscription_status in ('active', 'past_due') paying
  from public.profiles where not coalesce(is_internal, false) and created_at < p_now
),
st as materialized (
  select s.user_id, s.created_at t, s.metadata m, s.age_group, s.word_count, p.paying,
    case when btrim(coalesce(s.observations, '')) = '' then null else array_length(regexp_split_to_array(btrim(s.observations), '\s+'), 1) end note_words
  from public.stories s join people p on p.id = s.user_id where s.created_at < p_now
),
ws as materialized (
  select e.user_id, e.created_at t, p.paying from public.page_events e join people p on p.id = e.user_id
  where e.event_type in ('statement_created', 'statement_drafted') and e.created_at < p_now
),
w as materialized (select user_id, t, paying from st union all select user_id, t, paying from ws),
pay as materialized (
  select x.user_id, coalesce(x.stripe_created_at, x.received_at) t, x.amount, lower(coalesce(x.currency, 'nzd')) currency
  from public.stripe_webhook_events x join people p on p.id = x.user_id
  where x.type = 'invoice.paid' and x.amount > 0 and coalesce(x.stripe_created_at, x.received_at) < p_now
),
firsts as materialized (select user_id, min(t) t from pay group by 1),
vis as materialized (select v.* from public.owner_real_visits((select from_ from lim) - interval '1 day', p_now) v where v.t0 >= (select from_ from lim)),
-- What became of the accounts made in a visit.
made as materialized (
  select v.sid, v.n, a.id, exists (select 1 from w where w.user_id = a.id) wrote, exists (select 1 from firsts f where f.user_id = a.id) paid
  from vis v join people a on a.signup_session_id = v.sid and a.created_at between v.t0 - interval '1 minute' and v.t1 + interval '30 minutes' where v.acc > 0
),
visit as materialized (
  select v.*, v.t0 >= (select since from lim) inside, coalesce(d.wrote, 0) wrote, coalesce(d.paid, 0) paid
  from vis v left join (select sid, n, count(*) filter (where wrote) wrote, count(*) filter (where paid) paid from made group by 1, 2) d on d.sid = v.sid and d.n = v.n
),
app as materialized (
  select e.user_id, e.event_type, e.device, e.created_at t, p.paying from public.page_events e join people p on p.id = e.user_id
  where e.created_at >= (select since from lim) and e.created_at < p_now and coalesce(e.metadata->>'auto', '') <> 'true'
),
-- Where each writer is: their own clock if their browser gave one we know, or the country their stories are written for.
clocks as materialized (
  select distinct on (user_id) user_id, metadata->>'tz' tz from public.page_events
  where user_id is not null and metadata->>'tz' in ('Pacific/Auckland', 'Australia/Sydney', 'Australia/Melbourne', 'Australia/Hobart', 'Australia/Brisbane', 'Australia/Perth',
    'Australia/Adelaide', 'Australia/Darwin', 'Europe/London', 'Europe/Dublin') and created_at < p_now
  order by user_id, created_at desc
),
home as materialized (
  select distinct on (user_id) user_id, m->'storySettings'->>'framework' f from st where m->'storySettings'->>'framework' is not null order by user_id, t desc
),
writer as materialized (
  select p.id, p.paying, coalesce(c.tz, case h.f when 'AU' then 'Australia/Sydney' when 'UK' then 'Europe/London' when 'IE' then 'Europe/Dublin' else 'Pacific/Auckland' end) tz,
    case when c.tz like 'Australia/%' then 'AU' when c.tz = 'Pacific/Auckland' then 'NZ' when c.tz is null and h.f in ('AU', 'NZ') then h.f else 'other' end place
  from people p left join clocks c on c.user_id = p.id left join home h on h.user_id = p.id
),
months as (
  select l::date m, extract(year from age(date_trunc('month', p_now at time zone 'Pacific/Auckland'), l))::int * 12 + extract(month from age(date_trunc('month', p_now at time zone 'Pacific/Auckland'), l))::int ages
  from generate_series(date_trunc('month', p_now at time zone 'Pacific/Auckland') - interval '7 months', date_trunc('month', p_now at time zone 'Pacific/Auckland'), interval '1 month') l
),
joined as materialized (select id, date_trunc('month', created_at at time zone 'Pacific/Auckland')::date m from people),
active as materialized (select distinct user_id, date_trunc('month', t at time zone 'Pacific/Auckland')::date m from w)
select jsonb_build_object(
  'since', (select (since at time zone 'Pacific/Auckland')::date from lim),
  'counted_from', (select (min(created_at) at time zone 'Pacific/Auckland')::date from public.page_events),
  'app_counted_from', (select (min(created_at) at time zone 'Pacific/Auckland')::date from public.page_events where user_id is not null and event_type = 'app_generate_click'),
  -- The row without a week is last week up to this hour.
  'weeks', (select jsonb_agg(q order by q.week nulls last) from (
      select week,
        (select count(*) from visit v where v.t0 >= a and v.t0 < b) visits, (select count(*) from visit v where v.tried and v.t0 >= a and v.t0 < b) tried,
        (select count(*) from people p where p.created_at >= a and p.created_at < b) accounts,
        (select count(*) from st where t >= a and t < b) stories, (select count(*) from ws where t >= a and t < b) statements,
        (select count(distinct user_id) from w where t >= a and t < b) writers,
        (select count(*) from firsts where t >= a and t < b) first_payments,
        (select coalesce(sum(amount) filter (where currency = 'nzd'), 0) from pay where t >= a and t < b) nzd,
        (select coalesce(sum(amount) filter (where currency = 'aud'), 0) from pay where t >= a and t < b) aud
      from weeks) q),
  'sources', coalesce((select jsonb_agg(q) from (
      select rh host, us utm, um medium, sum(c)::int visits, sum(tr)::int tried, sum(ac)::int accounts, sum(wr)::int wrote, sum(pd)::int paid, jsonb_object_agg(wk, c) weeks from (
        select rh, us, um, date_trunc('week', t0 at time zone 'Pacific/Auckland')::date wk, count(*) c, count(*) filter (where tried) tr, sum(acc) ac, sum(wrote) wr, sum(paid) pd
        from visit where inside group by 1, 2, 3, 4) z group by 1, 2, 3 order by 4 desc limit 300) q), '[]'::jsonb),
  'pages', coalesce((select jsonb_agg(q) from (
      select lp, count(*) filter (where inside) visits, count(*) filter (where inside and tried) tried, coalesce(sum(acc) filter (where inside), 0)::int accounts,
        coalesce(sum(wrote) filter (where inside), 0)::int wrote, coalesce(sum(paid) filter (where inside), 0)::int paid,
        count(*) filter (where t0 >= p_now - interval '28 days') d28, count(*) filter (where t0 >= p_now - interval '56 days' and t0 < p_now - interval '28 days') p28
      from visit group by 1 order by 2 desc, 1 limit 400) q), '[]'::jsonb),
  'places', coalesce((select jsonb_agg(q) from (
      select country, tz, count(*) visits, count(*) filter (where tried) tried, sum(acc)::int accounts, sum(wrote)::int wrote, sum(paid)::int paid from visit where inside group by 1, 2 order by 3 desc limit 60) q), '[]'::jsonb),
  'countries', (select jsonb_agg(q) from (
      select c.place, (select count(distinct w.user_id) from w join writer r on r.id = w.user_id where r.place = c.place and w.t >= (select since from lim)) writers,
        (select count(*) from st join writer r on r.id = st.user_id where r.place = c.place and st.t >= (select since from lim)) stories,
        (select count(*) from ws join writer r on r.id = ws.user_id where r.place = c.place and ws.t >= (select since from lim)) statements,
        (select count(*) from people p join writer r on r.id = p.id where p.paying and r.place = c.place) payers
      from (values ('NZ'), ('AU'), ('other')) c(place)) q),
  'clock', coalesce((select jsonb_agg(q) from (
      select extract(isodow from w.t at time zone r.tz)::int d, extract(hour from w.t at time zone r.tz)::int h, count(*) c, count(*) filter (where w.paying) payers
      from w join writer r on r.id = w.user_id where w.t >= (select since from lim) group by 1, 2) q), '[]'::jsonb),
  -- Different people a day: one long sitting on a Sunday is one person, not a busy day.
  'days', coalesce((select jsonb_agg(q order by q.d) from (
      select extract(isodow from w.t at time zone r.tz)::int d, count(*) c, count(distinct w.user_id) people from w join writer r on r.id = w.user_id where w.t >= (select since from lim) group by 1) q), '[]'::jsonb),
  'ways', jsonb_build_object(
    'input', coalesce((select jsonb_object_agg(k, c) from (select coalesce(m->>'inputMethod', 'none') k, count(*) c from st where t >= (select since from lim) group by 1) q), '{}'::jsonb),
    'framework', coalesce((select jsonb_object_agg(k, c) from (select coalesce(m->'storySettings'->>'framework', 'none') k, count(*) c from st where t >= (select since from lim) group by 1) q), '{}'::jsonb),
    'ages', coalesce((select jsonb_object_agg(k, c) from (select coalesce(nullif(btrim(lower(age_group)), ''), 'none') k, count(*) c from st where t >= (select since from lim) group by 1 order by 2 desc limit 40) q), '{}'::jsonb),
    'device', coalesce((select jsonb_object_agg(k, c) from (select coalesce(device, 'none') k, count(*) c from app where event_type in ('app_generate_click', 'app_statement_started') group by 1) q), '{}'::jsonb),
    'shape', (select jsonb_build_object('stories', count(*), 'note_words', round(percentile_cont(0.5) within group (order by note_words)), 'story_words', round(percentile_cont(0.5) within group (order by word_count)),
        'quoted', count(*) filter (where length(m->>'childVoice') > 4), 'edited', count(*) filter (where m ? 'editedAt'), 'by_payers', count(*) filter (where paying)) from st where t >= (select since from lim))),
  'cohorts', (select jsonb_agg(q order by q.month) from (
      select m.m as month, m.ages, (select count(*) from joined j where j.m = m.m) accounts,
        (select count(*) from joined j where j.m = m.m and exists (select 1 from w where w.user_id = j.id)) wrote,
        (select count(*) from joined j join firsts f on f.user_id = j.id where j.m = m.m) paid,
        (select count(*) from joined j join people p on p.id = j.id where j.m = m.m and p.paying) paying,
        (select coalesce(jsonb_object_agg(k, c), '{}'::jsonb) from (select extract(year from age(a.m, j.m))::int * 12 + extract(month from age(a.m, j.m))::int k, count(*) c
          from joined j join active a on a.user_id = j.id and a.m >= j.m where j.m = m.m group by 1) z) stay
      from months m) q),
  'uses', coalesce((select jsonb_agg(q) from (
      select event_type e, count(distinct user_id) people, count(distinct user_id) filter (where paying) payers, count(*) times, max(t) last from app group by 1 order by 2 desc, 4 desc limit 120) q), '[]'::jsonb)
);
$$;

-- ---------------------------------------------------------------- 3. just now
create or replace function public.owner_feed(p_now timestamptz default now(), p_limit integer default 40)
returns jsonb language sql stable security definer set search_path = public as $$
with people as materialized (
  select id, public.owner_first_name(full_name) name, created_at, plan <> 'free' and subscription_status in ('active', 'past_due') paying
  from public.profiles where not coalesce(is_internal, false) and created_at < p_now
),
vis as materialized (select v.* from public.owner_real_visits(p_now - interval '14 days', p_now) v),
happened as (
  select s.created_at at, 'story' k, p.id, p.name, p.paying, s.metadata->>'inputMethod' how, null::text place, null::text host, null::text utm, null::integer amount, null::text currency
    from public.stories s join people p on p.id = s.user_id where s.created_at > p_now - interval '14 days' and s.created_at < p_now
  union all select e.created_at, 'statement', p.id, p.name, p.paying, null, null, null, null, null, null
    from public.page_events e join people p on p.id = e.user_id where e.event_type in ('statement_created', 'statement_drafted') and e.created_at > p_now - interval '14 days' and e.created_at < p_now
  union all select p.created_at, 'account', p.id, p.name, p.paying, v.device, v.country, v.rh, v.us, null, null
    from people p join public.profiles f on f.id = p.id left join lateral (select * from vis where vis.sid = f.signup_session_id and p.created_at between vis.t0 - interval '1 minute' and vis.t1 + interval '30 minutes' order by vis.t0 desc limit 1) v on true
    where p.created_at > p_now - interval '14 days'
  union all select coalesce(x.stripe_created_at, x.received_at), case when x.type = 'invoice.paid' then 'paid' else 'refused' end, p.id, p.name, p.paying, null, null, null, null, x.amount, lower(coalesce(x.currency, 'nzd'))
    from public.stripe_webhook_events x join people p on p.id = x.user_id
    where x.type in ('invoice.paid', 'invoice.payment_failed') and x.amount > 0 and coalesce(x.stripe_created_at, x.received_at) > p_now - interval '14 days' and coalesce(x.stripe_created_at, x.received_at) < p_now
  union all select e.created_at, 'checkout', p.id, p.name, p.paying, null, null, null, null, null, null
    from public.page_events e join people p on p.id = e.user_id where e.event_type = 'checkout_started' and e.created_at > p_now - interval '14 days' and e.created_at < p_now
  union all select e.created_at, 'leader', null, null, null, null, null, null, null, null, null
    from public.page_events e where e.event_type = 'leader_check_opened' and coalesce(e.metadata->>'auto', '') <> 'true' and e.created_at > p_now - interval '14 days' and e.created_at < p_now
  -- Somebody without an account who got a finished draft, in a visit that counts.
  union all select e.created_at, case when e.event_type = 'demo_completed' then 'tried_story' else 'tried_statement' end, null, null, null, v.device, v.country, v.rh, v.us, null, null
    from public.page_events e join vis v on v.sid = e.session_id and e.created_at between v.t0 and v.t1
    where e.user_id is null and e.event_type in ('demo_completed', 'transition_demo_completed', 'guide_drafter_finished') and e.created_at > p_now - interval '14 days' and e.created_at < p_now
)
select coalesce(jsonb_agg(q), '[]'::jsonb) from (select * from happened order by at desc, k, id limit least(greatest(coalesce(p_limit, 40), 1), 200)) q;
$$;

do $$
declare f text;
begin
  foreach f in array array['owner_real_visits(timestamptz, timestamptz)', 'owner_visits(timestamptz, timestamptz)', 'owner_numbers(timestamptz, integer)', 'owner_feed(timestamptz, integer)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
