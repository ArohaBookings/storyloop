-- The owner's numbers page (20261225_owner_numbers.sql), on a small month whose every answer is known by hand.
-- "Now" is Wednesday 23 December 2026, 8am in New Zealand: the week began on Monday 21 December.
do $$
declare
  t0 timestamptz := '2026-12-23 08:00:00+13';
  tui uuid := gen_random_uuid(); bo uuid := gen_random_uuid(); ours uuid := gen_random_uuid(); fern uuid := gen_random_uuid();
  j jsonb; w jsonb; f jsonb; v jsonb; id_ uuid; n int;
begin
  -- Rows other tests left behind are not customers, visits or writing here.
  update public.profiles set is_internal = true; delete from public.page_events;
  foreach id_ in array array[tui, bo, ours, fern] loop insert into auth.users (id) values (id_); end loop;
  insert into public.profiles (id, full_name, email, plan, subscription_status, created_at, is_internal, signup_session_id) values
    (tui, 'Tui Walker', 'tui@numbers.test', 'educator', 'active', '2026-10-10 09:00+13', false, null),
    (bo, 'Bo', 'bo@numbers.test', 'free', 'free', '2026-12-15 10:05+13', false, 'v-face'),
    (fern, 'fern@numbers.test', 'fern@numbers.test', 'free', 'free', '2026-12-22 09:00+13', false, null),
    (ours, 'Test', 'o@numbers.test', 'educator', 'active', '2026-12-22 09:00+13', true, null);
  insert into public.stripe_webhook_events (event_id, type, status, received_at, user_id, amount, currency) values
    ('n1', 'invoice.paid', 'processed', '2026-11-20 10:00+13', tui, 2100, 'nzd'), ('n2', 'invoice.paid', 'processed', '2026-12-22 10:00+13', tui, 2100, 'nzd'),
    ('n3', 'invoice.paid', 'processed', '2026-12-22 11:00+13', ours, 9900, 'nzd'), ('n4', 'invoice.payment_failed', 'processed', '2026-12-21 11:00+13', bo, 1900, 'aud'), ('n5', 'invoice.paid', 'processed', '2026-12-15 07:00+13', tui, 0, 'nzd');
  insert into public.stories (user_id, created_at, observations, word_count, age_group, metadata) values
    -- Tui, this week and last: Monday 9am and 9.30am, and last Tuesday 10am (inside "last week by this hour") and last Friday 3pm (not inside it).
    (tui, '2026-12-21 09:00+13', 'one two three four', 300, '3-4 years', '{"inputMethod":"typed","childVoice":"I did it","storySettings":{"framework":"NZ"},"editedAt":"x"}'),
    (tui, '2026-12-21 09:30+13', 'one two', 400, '3-4', '{"inputMethod":"voice","childVoice":"","storySettings":{"framework":"NZ"}}'),
    (tui, '2026-12-15 10:00+13', 'one two three', 200, 'Not provided', '{"inputMethod":"typed","storySettings":{"framework":"NZ"}}'),
    (tui, '2026-12-18 15:00+13', null, null, null, '{}'),
    -- Bo is in Sydney: 11pm Monday in New Zealand is 9pm there. And one from next year, which has not happened.
    (bo, '2026-12-21 23:00+13', 'a b c d e f', 500, '4 years', '{"inputMethod":"typed","storySettings":{"framework":"AU"}}'),
    (bo, '2027-02-01 09:00+13', 'later', 100, null, '{}'), (ours, '2026-12-22 09:00+13', 'ours', 100, null, '{}');
  insert into public.page_events (event_type, session_id, user_id, path, referrer_host, utm_source, utm_medium, device, country, metadata, created_at) values
    -- Two visits from Google to the same page, one of them trying it; one from Facebook that made Bo's account; a script; one of ours; and somebody in England.
    ('page_view', 'v-goog1', null, '/tlds-examples?x=1', 'google.com', null, null, 'desktop', 'AU', '{"tz":"Australia/Brisbane"}', '2026-12-15 09:00+13'),
    ('guide_drafter_started', 'v-goog1', null, '/tlds-examples', 'google.com', null, null, 'desktop', 'AU', '{}', '2026-12-15 09:01+13'),
    ('guide_drafter_finished', 'v-goog1', null, '/tlds-examples', 'google.com', null, null, 'desktop', 'AU', '{}', '2026-12-15 09:02+13'),
    ('page_view', 'v-goog2', null, '/tlds-examples', 'google.com', null, null, 'mobile', 'NZ', '{}', '2026-12-22 09:00+13'),
    ('page_view', 'v-face', null, '/', 'm.facebook.com', 'facebook', 'group', 'mobile', 'AU', '{"tz":"Australia/Sydney"}', '2026-12-15 10:00+13'),
    ('signup_view', 'v-face', null, '/signup', 'm.facebook.com', null, null, 'mobile', 'AU', '{}', '2026-12-15 10:03+13'),
    ('page_view', 'v-auto', null, '/', '', null, null, 'desktop', 'NZ', '{"auto":"true"}', '2026-12-22 09:00+13'),
    ('page_view', 'v-uk', null, '/', '', null, null, 'desktop', 'GB', '{}', '2026-12-22 09:00+13'),
    -- Signed in: Bo's own clock, a statement, a copy, and something a script did.
    ('page_view', 's-bo', bo, '/history', null, null, null, 'mobile', 'AU', '{"tz":"Australia/Sydney"}', '2026-12-21 23:00+13'),
    ('statement_created', 's-tui', tui, '/api/x', null, null, null, 'server', null, '{}', '2026-12-22 14:00+13'),
    ('app_generate_click', 's-tui', tui, '/generate', null, null, null, 'desktop', 'NZ', '{}', '2026-12-21 09:00+13'),
    ('app_generate_click', 's-bo', bo, '/generate', null, null, null, 'mobile', 'AU', '{}', '2026-12-21 23:00+13'),
    ('app_story_copied', 's-tui', tui, '/generate', null, null, null, 'desktop', 'NZ', '{}', '2026-12-21 09:05+13'),
    ('app_story_copied', 's-tui', tui, '/generate', null, null, null, 'desktop', 'NZ', '{"auto":"true"}', '2026-12-21 09:06+13'),
    ('leader_check_opened', 's-lead', null, '/check/:code', null, null, null, 'mobile', 'NZ', '{}', '2026-12-20 12:00+13');

  j := public.owner_numbers(t0, 4);
  -- 1. The weeks: four Mondays, the last one this week, and one more row for last week up to this hour.
  assert jsonb_array_length(j->'weeks') = 5 and j->'weeks'->0->>'week' = '2026-11-30' and j->'weeks'->3->>'week' = '2026-12-21' and j->'weeks'->4->>'week' is null, 'weeks ' || (j->'weeks')::text;
  w := j->'weeks'->3;
  assert (w->>'visits')::int = 1 and (w->>'accounts')::int = 1 and (w->>'stories')::int = 3 and (w->>'statements')::int = 1 and (w->>'writers')::int = 2 and (w->>'nzd')::int = 2100 and (w->>'first_payments')::int = 0, 'this week ' || w::text;
  w := j->'weeks'->2;
  assert (w->>'visits')::int = 2 and (w->>'tried')::int = 1 and (w->>'accounts')::int = 1 and (w->>'stories')::int = 2, 'last week ' || w::text;
  w := j->'weeks'->4;
  assert (w->>'visits')::int = 2 and (w->>'stories')::int = 1 and (w->>'accounts')::int = 1, 'last week by this hour leaves out Friday: ' || w::text;
  assert (select sum((x->>'first_payments')::int) from jsonb_array_elements(public.owner_numbers(t0, 12)->'weeks') x where x->>'week' is not null) = 1, 'the first payment is counted once, in November';
  assert (select count(*) from jsonb_array_elements(public.owner_numbers(t0, 9999)->'weeks') x where x->>'week' is not null) = 52 and jsonb_array_length(public.owner_numbers(t0, 0)->'weeks') = 3, 'the span has a floor and a ceiling';

  -- 2. Sources and pages: whose accounts, and what became of them. The query on the address is dropped; scripts, ours and other countries are not visitors.
  assert jsonb_array_length(j->'sources') = 2, 'sources ' || (j->'sources')::text;
  assert (select (x->>'visits')::int = 2 and (x->>'tried')::int = 1 and (x->>'accounts')::int = 0 and x->'weeks' = '{"2026-12-14": 1, "2026-12-21": 1}'::jsonb from jsonb_array_elements(j->'sources') x where x->>'host' = 'google.com'), 'google ' || (j->'sources')::text;
  assert (select (x->>'accounts')::int = 1 and (x->>'wrote')::int = 1 and (x->>'paid')::int = 0 and x->>'medium' = 'group' from jsonb_array_elements(j->'sources') x where x->>'utm' = 'facebook'), 'facebook made an account that wrote and has not paid';
  assert (select (x->>'visits')::int = 2 and (x->>'d28')::int = 2 and (x->>'p28')::int = 0 from jsonb_array_elements(j->'pages') x where x->>'lp' = '/tlds-examples'), 'pages ' || (j->'pages')::text;
  assert (select sum((x->>'visits')::int) from jsonb_array_elements(j->'places') x) = 3 and (select sum((x->>'visits')::int) from jsonb_array_elements(j->'weeks') x where x->>'week' is not null) = 3, 'every part counts the same three visits';

  -- 3. When and how they write: each by their own clock, nothing from the future, a long sitting is one person.
  assert (select (x->>'c')::int = 2 and (x->>'payers')::int = 2 from jsonb_array_elements(j->'clock') x where x->>'d' = '1' and x->>'h' = '9'), 'Monday 9am ' || (j->'clock')::text;
  assert exists (select 1 from jsonb_array_elements(j->'clock') x where x->>'d' = '1' and x->>'h' = '21' and x->>'c' = '1'), '11pm in Auckland is 9pm in Sydney: ' || (j->'clock')::text;
  assert (select sum((x->>'c')::int) from jsonb_array_elements(j->'clock') x) = 6, 'five stories and a statement';
  assert (select (x->>'c')::int = 3 and (x->>'people')::int = 2 from jsonb_array_elements(j->'days') x where x->>'d' = '1'), 'days ' || (j->'days')::text;
  assert j->'ways'->'input' = '{"typed": 3, "voice": 1, "none": 1}'::jsonb and j->'ways'->'framework' = '{"NZ": 3, "AU": 1, "none": 1}'::jsonb and j->'ways'->'device' = '{"desktop": 1, "mobile": 1}'::jsonb, 'ways ' || (j->'ways')::text;
  v := j->'ways'->'shape';
  assert (v->>'stories')::int = 5 and (v->>'quoted')::int = 1 and (v->>'edited')::int = 1 and (v->>'by_payers')::int = 4 and (v->>'story_words')::int = 350, 'shape ' || v::text;

  -- 4. Who stays: Tui joined in October and wrote in month 2 after; Bo and Fern joined in December, one wrote.
  assert (select (x->>'accounts')::int = 1 and (x->>'ages')::int = 2 and x->'stay' = '{"2": 1}'::jsonb and (x->>'paying')::int = 1 and (x->>'paid')::int = 1 from jsonb_array_elements(j->'cohorts') x where x->>'month' = '2026-10-01'), 'October ' || (j->'cohorts')::text;
  assert (select (x->>'accounts')::int = 2 and (x->>'wrote')::int = 1 and x->'stay' = '{"0": 1}'::jsonb from jsonb_array_elements(j->'cohorts') x where x->>'month' = '2026-12-01'), 'December ' || (j->'cohorts')::text;
  assert (select (x->>'writers')::int = 1 and (x->>'stories')::int = 4 and (x->>'payers')::int = 1 from jsonb_array_elements(j->'countries') x where x->>'place' = 'NZ') and (select (x->>'stories')::int = 1 from jsonb_array_elements(j->'countries') x where x->>'place' = 'AU'), 'countries ' || (j->'countries')::text;
  assert (select (x->>'times')::int = 1 and (x->>'people')::int = 1 and (x->>'payers')::int = 1 from jsonb_array_elements(j->'uses') x where x->>'e' = 'app_story_copied'), 'a script''s copy is not a person''s';

  -- 5. Just now: newest first, first names only, no address as a name, nothing of ours, no free invoice, a stranger only when the visit counts.
  f := public.owner_feed(t0, 50);
  select count(*) into n from jsonb_array_elements(f) x;
  assert f->0->>'k' = 'statement' and f->0->>'name' = 'Tui', 'newest first ' || (f->0)::text;
  assert not (f::text like '%Walker%') and not (f::text like '%@%') and exists (select 1 from jsonb_array_elements(f) x where x->>'k' = 'account' and x->>'name' = 'No name given'), 'names ' || f::text;
  assert (select count(*) from jsonb_array_elements(f) x where x->>'k' = 'paid') = 1 and (select count(*) from jsonb_array_elements(f) x where x->>'k' = 'refused' and x->>'currency' = 'aud') = 1, 'money ' || f::text;
  assert (select x->>'host' = 'm.facebook.com' and x->>'place' = 'AU' and x->>'how' = 'mobile' from jsonb_array_elements(f) x where x->>'k' = 'account' and x->>'name' = 'Bo'), 'where Bo came from ' || f::text;
  assert (select count(*) from jsonb_array_elements(f) x where x->>'k' = 'tried_statement' and x->>'id' is null and x->>'place' = 'AU') = 1 and (select count(*) from jsonb_array_elements(f) x where x->>'k' = 'leader') = 1, 'a stranger and a leader ' || f::text;
  assert not exists (select 1 from jsonb_array_elements(f) x where x->>'name' = 'Test' or (x->>'at')::timestamptz > t0), 'nothing of ours, nothing from the future';
  assert jsonb_array_length(public.owner_feed(t0, 2)) = 2, 'as many as asked';

  -- 6. The path on Today counts the same visits from the same definition.
  assert (select sum((x->>'visits')::int) from jsonb_array_elements(public.owner_visits(t0)->'path') x) = 3 and (select sum((x->>'accounts')::int) from jsonb_array_elements(public.owner_visits(t0)->'path') x) = 1, 'the path ' || (public.owner_visits(t0)->'path')::text;

  -- 7. Closed to everyone but the server.
  assert not has_function_privilege('anon', 'public.owner_numbers(timestamptz, integer)', 'execute') and not has_function_privilege('authenticated', 'public.owner_feed(timestamptz, integer)', 'execute')
    and not has_function_privilege('authenticated', 'public.owner_real_visits(timestamptz, timestamptz)', 'execute') and has_function_privilege('service_role', 'public.owner_numbers(timestamptz, integer)', 'execute'), 'who may ask';
  delete from public.page_events; delete from public.stripe_webhook_events where event_id ~ '^n[0-9]+$';
  delete from public.stories where user_id = any (array[tui, bo, ours, fern]); delete from public.profiles where id = any (array[tui, bo, ours, fern]);
  raise notice 'all 30 checks passed';
end $$;
