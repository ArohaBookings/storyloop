-- The owner's numbers (20261223_owner_home.sql), on a small month whose every
-- answer is known by hand. Raises on the first wrong one.
do $$
declare
  t0 timestamptz := '2026-12-23 08:00:00+13';
  payer uuid := gen_random_uuid(); quiet uuid := gen_random_uuid(); refused uuid := gen_random_uuid(); gone uuid := gen_random_uuid();
  fresh uuid := gen_random_uuid(); two uuid := gen_random_uuid(); ours uuid := gen_random_uuid(); regular uuid := gen_random_uuid(); leader uuid := gen_random_uuid(); helper uuid := gen_random_uuid();
  team uuid; j jsonb; r jsonb; i int; id_ uuid;
begin
  -- Rows other tests left behind are not customers here.
  update public.profiles set is_internal = true;
  foreach id_ in array array[payer, quiet, refused, gone, fresh, two, ours, regular, leader, helper] loop insert into auth.users (id) values (id_); end loop;
  insert into public.profiles (id, full_name, email, plan, subscription_status, created_at, current_period_end, is_internal, signup_session_id) values
    (payer, 'Tui Walker', 'tui@owner.test', 'educator', 'active', t0 - interval '100 days', t0 + interval '10 days', false, null),
    (quiet, 'Moana', 'm@owner.test', 'educator', 'active', t0 - interval '100 days', t0 + interval '2 days', false, null),
    (refused, 'r@owner.test', 'r@owner.test', 'educator', 'past_due', t0 - interval '100 days', t0 - interval '1 day', false, null),
    (gone, 'Rose', 'g@owner.test', 'free', 'cancelled', t0 - interval '100 days', null, false, null),
    (fresh, 'Fern', 'f@owner.test', 'free', 'free', t0 - interval '3 days', null, false, 'visit-fresh'),
    (two, 'Josie', 'j@owner.test', 'free', 'free', t0 - interval '8 days', null, false, null),
    (ours, 'Test', 'o@owner.test', 'educator', 'active', t0 - interval '3 days', t0 + interval '1 day', true, 'visit-ours'),
    (regular, 'Leilani', 'l@owner.test', 'free', 'free', t0 - interval '90 days', null, false, null),
    (leader, 'Kate', 'k@owner.test', 'centre_starter', 'trialing', t0 - interval '6 days', null, false, null),
    (helper, 'Sam', 's@owner.test', 'free', 'free', t0 - interval '5 days', null, false, null);
  insert into public.stripe_webhook_events (event_id, type, status, received_at, user_id, amount, currency) values
    ('o1', 'invoice.paid', 'processed', t0 - interval '80 days', payer, 2100, 'nzd'), ('o2', 'invoice.paid', 'processed', t0 - interval '50 days', payer, 2100, 'nzd'), ('o3', 'invoice.paid', 'processed', t0 - interval '20 days', payer, 2100, 'nzd'),
    ('o4', 'invoice.paid', 'processed', t0 - interval '28 days', quiet, 1900, 'aud'), ('o5', 'invoice.paid', 'processed', t0 - interval '33 days', refused, 2100, 'nzd'),
    ('o6', 'invoice.payment_failed', 'processed', t0 - interval '2 days', refused, 2100, 'nzd'), ('o7', 'invoice.payment_failed', 'processed', t0 - interval '1 day', refused, 2100, 'nzd'),
    ('o8', 'invoice.paid', 'processed', t0 - interval '45 days', gone, 2100, 'nzd'), ('o9', 'customer.subscription.deleted', 'processed', t0 - interval '15 days', gone, null, null),
    ('o10', 'invoice.paid', 'processed', t0 - interval '2 days', ours, 9900, 'nzd'), ('o11', 'invoice.paid', 'processed', t0 - interval '3 days', payer, 0, 'nzd'),
    ('o12', 'invoice.payment_failed', 'processing', t0 - interval '1 hour', payer, 2100, 'nzd');
  insert into public.stories (user_id, created_at, metadata) values
    (payer, t0 - interval '1 day', '{"inputMethod":"typed"}'), (payer, t0 - interval '1 day' + interval '10 minutes', '{"inputMethod":"voice"}'), (payer, t0 - interval '1 day' + interval '20 minutes', '{"inputMethod":"typed"}'),
    (quiet, t0 - interval '60 days', '{}'), (two, t0 - interval '7 days', '{}'), (two, t0 - interval '4 days', '{}'), (ours, t0 - interval '1 day', '{}'), (helper, t0 - interval '4 days', '{}');
  for i in 1..3 loop insert into public.stories (user_id, created_at) values (regular, '2026-11-05 10:00+13'::timestamptz + make_interval(days => i)), (regular, '2026-12-04 10:00+13'::timestamptz + make_interval(days => i)); end loop;

  -- 1. Money: ours is never counted, the first charge that went through is a first payment, a free invoice is not.
  j := public.owner_money(t0, array[t0 - interval '12 days']);
  assert (j->>'payers')::int = 3, 'payers ' || (j->>'payers');
  assert (j->>'nzd')::int = 4200 and (j->>'aud')::int = 1900, 'monthly money ' || (j->>'nzd') || ' ' || (j->>'aud');
  assert (j->'first_payments'->>'d30')::int = 1 and (j->'first_payments'->>'d56')::int = 3, 'first payments ' || (j->'first_payments')::text;
  assert (j->'lost_counts'->>'d28')::int = 1 and j->'lost'->0->>'name' = 'Rose', 'lost ' || (j->'lost')::text;
  assert (j->'refused'->>'people')::int = 2 and (j->'refused'->>'tries')::int = 3 and (j->'refused'->>'unpaid')::int = 1, 'refused ' || (j->'refused')::text;
  assert j->'refused'->'unpaid_list'->0->>'name' = 'No name given', 'an address is never shown as a name';
  assert jsonb_array_length(j->'renewals') = 2 and j->'renewals'->0->>'name' = 'Moana' and (j->'renewals'->0->>'quiet')::boolean and not (j->'renewals'->1->>'quiet')::boolean, 'renewals ' || (j->'renewals')::text;
  assert (j->'renewals_7'->>'due')::int = 1 and (j->'renewals_7'->>'quiet')::int = 1, 'renewals in 7 days';
  assert (j->>'writing_30')::int = 1, 'paying and writing ' || (j->>'writing_30');
  -- Quiet is no story, no statement and no signed-in page for 21 days; /api/me alone never decides it.
  insert into public.page_events (event_type, session_id, user_id, path, metadata, created_at) values ('page_view', 'qv', quiet, '/history', '{}', t0 - interval '20 days');
  j := public.owner_money(t0);
  assert not (j->'renewals'->0->>'quiet')::boolean and (j->>'writing_30')::int = 1, 'a page view is being here, and not writing';
  update public.page_events set event_type = 'statement_created', created_at = t0 - interval '22 days' where session_id = 'qv';
  j := public.owner_money(t0);
  assert (j->'renewals'->0->>'quiet')::boolean and (j->>'writing_30')::int = 2, 'a statement is writing, and 22 days without anything is quiet';
  assert (select x->>'last_story' < x->>'last_wrote' and x->>'last_wrote' = x->>'last_here' from jsonb_array_elements(public.owner_people(t0)->'payers') x where x->>'name' = 'Moana'), 'people carries when they wrote and were here';
  delete from public.page_events where session_id = 'qv';
  update public.profiles set last_seen_at = t0 - interval '3 days' where id = quiet;
  assert not (public.owner_money(t0)->'renewals'->0->>'quiet')::boolean, 'seen by /api/me counts too';
  update public.profiles set last_seen_at = null where id = quiet;
  -- A statement written from a child's saved stories is writing too (it has its own event).
  insert into public.page_events (event_type, session_id, user_id, path, metadata, created_at) values ('statement_drafted', 'qd', quiet, '/children/x/transition', '{}', t0 - interval '2 days');
  assert (public.owner_money(t0)->>'writing_30')::int = 2, 'a statement from saved stories is writing';
  delete from public.page_events where session_id = 'qd';
  -- Money handed back did not come in: AU$19 paid 28 days ago, NZ$21 twenty days ago, NZ$10 of it given back since.
  insert into public.stripe_webhook_events (event_id, type, status, received_at, user_id, amount, currency, summary) values ('o13', 'charge.refunded', 'processed', t0 - interval '3 days', payer, 2100, 'nzd', 'Refunded NZ$10.00');
  select x into r from jsonb_array_elements(public.owner_money(t0)->'collected') x where x->>'currency' = 'nzd';
  assert (r->>'charges')::int = 1 and (r->>'total')::int = 1100 and (r->>'refunded')::int = 1000, 'a refund comes off what came in: ' || coalesce(r::text, 'none');
  -- Somebody who has booked their cancellation does not renew; kept after all, they do.
  insert into public.stripe_webhook_events (event_id, type, status, received_at, user_id, amount, currency, summary) values ('o14', 'customer.subscription.updated', 'processed', t0 - interval '2 days', quiet, 1900, 'aud', 'Cancelled Educator, keeps access until Fri 25 Dec');
  j := public.owner_money(t0);
  assert jsonb_array_length(j->'renewals') = 1 and (j->'renewals_7'->>'due')::int = 0 and (j->>'payers')::int = 3, 'a booked cancellation is not a renewal, and still pays until then: ' || (j->'renewals')::text;
  insert into public.stripe_webhook_events (event_id, type, status, received_at, user_id, amount, currency, summary) values ('o15', 'customer.subscription.updated', 'processed', t0 - interval '1 day', quiet, 1900, 'aud', 'Changed their mind and kept Educator');
  assert jsonb_array_length(public.owner_money(t0)->'renewals') = 2, 'kept after all, so it renews';
  delete from public.stripe_webhook_events where event_id in ('o13', 'o14', 'o15');
  j := public.owner_money(t0, array[t0 - interval '12 days']);
  -- Twelve days ago: payer, quiet and refused were paying; gone had already left.
  select h into r from jsonb_array_elements(j->'history') h where (h->>'d')::timestamptz = t0 - interval '12 days';
  assert (r->>'payers')::int = 3, 'history leaves out somebody who has gone: ' || coalesce(r::text, 'none');

  -- 2. People.
  j := public.owner_people(t0);
  assert (j->>'payers_total')::int = 2 and (j->>'payers_wrote_14')::int = 1, 'payers who wrote';
  assert j->'payers'->0->>'name' = 'Tui' and (j->'payers'->0->>'stories_30')::int = 3 and (j->'payers'->0->'uses'->>'by_typed')::int = 2, 'a payer row ' || (j->'payers'->0)::text;
  assert (j->>'regular_free')::int = 1, 'regular free users';
  assert j->'likely'->0->>'name' = 'Leilani' and (j->'likely'->0->>'full_months')::int = 2, 'likely ' || (j->'likely')::text;
  assert jsonb_array_length(j->'stopped_at_two') = 1 and j->'stopped_at_two'->0->>'name' = 'Josie', 'stopped at two';
  assert (j->'signups'->>'d7')::int = 3 and (j->'signups'->>'d7_wrote')::int = 1, 'signups ' || (j->'signups')::text;

  -- 3. Visits: one real one that tried it and made an account, one after 31 quiet minutes, ours, a script, a crawler and another country left out.
  insert into public.page_events (event_type, session_id, user_id, path, device, country, metadata, created_at) values
    ('page_view', 'visit-fresh', null, '/tlds-examples?utm_source=x', 'mobile', 'NZ', '{"tz":"Pacific/Auckland"}', t0 - interval '3 days 10 minutes'), ('guide_drafter_seen', 'visit-fresh', null, '/tlds-examples', 'mobile', 'NZ', '{}', t0 - interval '3 days 9 minutes'),
    ('guide_drafter_started', 'visit-fresh', null, '/tlds-examples', 'mobile', 'NZ', '{}', t0 - interval '3 days 8 minutes'), ('signup_view', 'visit-fresh', null, '/signup', 'mobile', 'NZ', '{}', t0 - interval '3 days 5 minutes'),
    ('page_view', 'again', null, '/', 'desktop', 'AU', '{}', t0 - interval '40 days'), ('page_view', 'again', null, '/pricing', 'desktop', 'AU', '{}', t0 - interval '40 days' + interval '31 minutes'),
    ('page_view', 'visit-ours', ours, '/', 'desktop', 'NZ', '{}', t0 - interval '3 days'), ('page_view', 'script', null, '/', 'desktop', 'NZ', '{"auto":"true"}', t0 - interval '3 days'),
    ('page_view', 'crawler', null, '/', 'desktop', 'AU', '{"tz":"UTC"}', t0 - interval '3 days'), ('page_view', 'far', null, '/', 'desktop', 'US', '{}', t0 - interval '3 days'),
    ('page_view', 'member', payer, '/', 'desktop', 'NZ', '{}', t0 - interval '3 days');
  j := public.owner_visits(t0, t0 - interval '5 days');
  assert (select sum((x->>'visits')::int) from jsonb_array_elements(j->'path') x where x->>'part' = 'now') = 1, 'one real visit now: ' || (j->'path')::text;
  assert (select sum((x->>'visits')::int) from jsonb_array_elements(j->'path') x where x->>'part' = 'before') = 2, 'a new visit after 30 quiet minutes';
  select x into r from jsonb_array_elements(j->'path') x where x->>'part' = 'now';
  assert r->>'lp' = '/tlds-examples' and r->>'dev' = 'phone' and (r->>'met')::int = 1 and (r->>'tried')::int = 1 and (r->>'opened')::int = 1 and (r->>'accounts')::int = 1 and (r->>'tried_accounts')::int = 1, 'the visit ' || r::text;
  assert (j->'since_release'->0->>'visits')::int = 1, 'since the release';

  -- 4. After the account.
  insert into public.page_events (event_type, session_id, user_id, path, metadata, created_at) values
    ('wall_shown', 's1', regular, '/generate', '{"wall":"story"}', t0 - interval '2 hours'), ('wall_shown', 's2', two, '/try', '{"wall":"demo"}', t0 - interval '2 hours'), ('checkout_started', 's1', regular, '/billing', '{}', t0 - interval '1 hour'),
    ('statement_created', 's3', fresh, '/statement', '{}', t0 - interval '3 days' + interval '1 hour');
  j := public.owner_account_steps(t0);
  assert (select sum((x->>'n')::int) from jsonb_array_elements(j->'steps') x where x->>'step' = 'price' and x->>'part' = 'now') = 1, 'the demo wall is not the price';
  assert (select sum((x->>'n')::int) from jsonb_array_elements(j->'steps') x where x->>'step' = 'pressed') = 1, 'pressed';
  select x into r from jsonb_array_elements(j->'steps') x where x->>'step' = 'used' and x->>'dev' = 'phone';
  assert (r->>'n')::int = 1 and r->>'lp' = '/tlds-examples', 'a first statement counts as used, placed by the first visit';
  assert (j->'used_in_a_day'->>'accounts')::int = 4 and (j->'used_in_a_day'->>'used')::int = 1 + 0, 'used within a day ' || (j->'used_in_a_day')::text;
  assert (j->'first_sitting'->>'three')::int = 1, 'three in the first sitting';
  assert jsonb_array_length(public.owner_people(t0)->'price_today') = 1 and (public.owner_people(t0)->'price_today'->0->>'pressed')::boolean, 'met the price today';

  -- 5. Features: release is the first real use; ours never starts the clock.
  insert into public.page_events (event_type, session_id, user_id, metadata, created_at) values
    ('room_story_done', 'x', ours, '{}', t0 - interval '20 days'), ('room_offer_shown', 'a', payer, '{}', t0 - interval '9 days'), ('room_started', 'a', payer, '{"place":"visit"}', t0 - interval '9 days'),
    ('room_story_done', 'a', payer, '{}', t0 - interval '9 days'), ('room_story_done', 'a', payer, '{}', t0 - interval '9 days'), ('room_story_done', 'b', two, '{}', t0 - interval '8 days'),
    ('free_statement_limit', 'visit-fresh', null, '{}', t0 - interval '3 days 6 minutes'), ('free_statement_limit', 'nobody', null, '{}', t0 - interval '1 day'),
    ('writing_day_set', 'c', payer, '{"day":"tue"}', t0 - interval '3 days'), ('writing_day_set', 'd', two, '{"day":"thu"}', t0 - interval '1 day');
  j := public.owner_features(array['room_offer_shown', 'room_started', 'room_story_done', 'free_statement_limit', 'writing_day_set'], t0);
  assert (j->>'release')::timestamptz = t0 - interval '9 days', 'release ' || (j->>'release');
  assert (j->>'room_two')::int = 1, 'two or more from one pile';
  assert j->'limits' = '[true, false]'::jsonb, 'who met the limit and made an account ' || (j->'limits')::text;
  assert jsonb_array_length(j->'writing_days') = 2 and (j->'writing_days'->0->>'wrote')::boolean and not (j->'writing_days'->1->>'due')::boolean, 'writing days ' || (j->'writing_days')::text;
  assert (j->'visit'->>'times')::int = 1, 'visit day';

  -- 6. Centres.
  insert into public.centres (name, created_by, created_at, start_code) values ('Owner test centre', leader, t0 - interval '6 days', 'network-07') returning id into team;
  insert into public.centre_members (centre_id, user_id, role, status, joined_at) values (team, leader, 'owner', 'active', t0 - interval '6 days'), (team, helper, 'educator', 'active', t0 - interval '5 days');
  insert into public.page_events (event_type, session_id, metadata, created_at) values ('team_kit_opened', 'l1', '{"from":"network-07"}', t0 - interval '7 days'), ('team_kit_opened', 'l2', '{"from":"network-07"}', t0 - interval '6 days');
  j := public.owner_centres(t0);
  assert (j->>'teams_total')::int = 1 and (j->'teams'->0->>'joined')::int = 1 and (j->'teams'->0->>'written')::int = 1 and j->'teams'->0->>'start_code' = 'network-07', 'the team ' || (j->'teams')::text;
  assert j->'links'->0->>'code' = 'network-07' and (j->'links'->0->>'people')::int = 2, 'start links';

  -- 7. Health.
  insert into public.page_events (event_type, session_id, metadata, created_at) values
    ('signup_error', 'h1', '{"code":"missing_name"}', t0 - interval '1 day'), ('transition_demo_error', 'h5', '{"code":"free_used"}', t0 - interval '1 day'), ('oauth_error', 'h2', '{"code":"session_gone"}', t0 - interval '1 day'), ('page_exit', 'h3', '{"vitals":{"lcp":1000}}', t0 - interval '1 day'), ('page_exit', 'h4', '{"vitals":{"lcp":"bad"}}', t0 - interval '1 day');
  insert into public.email_events (email_type, delivery_status, metadata, opened_at, sent_at) values ('welcome', 'sent', '{"provider_status":"delivered"}', t0, t0 - interval '1 day'), ('welcome', 'failed', '{}', null, t0 - interval '1 day');
  j := public.owner_health(t0);
  assert jsonb_array_length(j->'errors') = 1 and j->'errors'->0->>'what' = 'session_gone', 'an empty box, or the one free draft already used, is not an error';
  assert (j->'speed'->0->>'loads')::int = 1 and (j->'speed'->0->>'p75')::int = 1000, 'speed';
  assert (j->'emails'->>'sent')::int = 1 and (j->'emails'->>'delivered')::int = 1 and (j->'emails'->>'opened')::int = 1 and (j->'emails'->>'failed')::int = 1, 'emails';
  assert (j->'payments'->>'stuck')::int >= 1, 'a stuck payment event';

  -- 8. Jobs remember their first and last good run.
  perform public.record_job_run('blog', true, null); perform public.record_job_run('blog', false, 'it stopped part way');
  assert (select runs = 2 and not last_ok and last_ok_at is not null and last_note = 'it stopped part way' from public.job_runs where job = 'blog'), 'the job row';

  -- 9. Nobody but the server.
  assert not has_function_privilege('anon', 'public.owner_people(timestamptz)', 'execute') and not has_function_privilege('authenticated', 'public.owner_money(timestamptz, timestamptz[])', 'execute'), 'closed to visitors and educators';
  assert not has_table_privilege('authenticated', 'public.search_snapshots', 'select') and not has_table_privilege('anon', 'public.job_runs', 'select'), 'tables closed';

  delete from public.page_events; delete from public.email_events; delete from public.job_runs; delete from public.centres where id = team;
  delete from public.stripe_webhook_events where event_id ~ '^o[0-9]+$'; delete from public.stories where user_id = any (array[payer, quiet, refused, gone, fresh, two, ours, regular, leader, helper]);
  delete from public.profiles where id = any (array[payer, quiet, refused, gone, fresh, two, ours, regular, leader, helper]);
  raise notice 'all 43 checks passed';
end $$;
