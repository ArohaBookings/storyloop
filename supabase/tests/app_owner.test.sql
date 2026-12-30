-- What happens in the app, for the owner's page, and the App Store's centre plans (20261230_app_owner_and_centres.sql).
create or replace function pg_temp.as_somebody(stmt text) returns text language plpgsql as $$
begin
  set local role authenticated;
  execute stmt;
  reset role;
  return 'allowed';
exception when insufficient_privilege then
  reset role;
  return 'refused';
end $$;

do $$
declare
  t0 timestamptz := '2026-12-29 20:00:00+13';
  tui uuid := gen_random_uuid(); bo uuid := gen_random_uuid(); ours uuid := gen_random_uuid(); id_ uuid;
  j jsonb; refused boolean := false; before_phones int; before_plans jsonb;
begin
  update public.profiles set is_internal = true;
  delete from private.allowance_uses where scope = 'app-first-story';
  delete from public.app_store_subscriptions;
  delete from public.page_events;
  foreach id_ in array array[tui, bo, ours] loop insert into auth.users (id) values (id_); end loop;
  insert into public.profiles (id, email, plan, subscription_status, is_internal, created_at, signup_source) values
    (tui, 'tui@app.test', 'free', 'free', false, t0 - interval '3 days', 'ios_app'), (bo, 'bo@app.test', 'free', 'free', false, t0 - interval '40 days', 'google'), (ours, 'ours@app.test', 'free', 'free', true, t0 - interval '3 days', 'ios_app');

  -- Nobody yet is noughts, not nothing.
  j := public.owner_app(t0 - interval '1 year');
  assert j = '{"phones":{"d7":0,"d28":0,"ever":0},"stories":{"d7":0,"d28":0,"ever":0},"people":{"d7":0,"d28":0,"ever":0},"joined":{"d7":0,"d28":0,"ever":0},"plans":[],"uses":[]}'::jsonb, '1 ' || j;

  insert into private.allowance_uses (scope, key_hash, used_at, keep_until) values
    ('app-first-story', 'one', t0 - interval '20 days', t0 + interval '1 year'), ('app-first-story', 'one', t0 - interval '1 day', t0 + interval '1 year'), ('app-first-story', 'one', t0 - interval '1 hour', t0 + interval '1 year'),
    ('app-first-story', 'two', t0 - interval '2 days', t0 + interval '1 year'), ('app-first-voice', 'three', t0 - interval '2 days', t0 + interval '1 year');
  insert into public.stories (user_id, created_at, observations, metadata) values
    (tui, t0 - interval '1 day', 'x', '{"app":"ios"}'), (tui, t0 - interval '10 days', 'x', '{"app":"ios"}'), (bo, t0 - interval '10 days', 'x', '{"app":"ios"}'), (bo, t0 - interval '1 day', 'x', '{}'),
    (ours, t0 - interval '1 day', 'x', '{"app":"ios"}'), (tui, t0 + interval '1 day', 'x', '{"app":"ios"}');
  insert into public.app_store_subscriptions (original_transaction_id, user_id, product_id, plan, status, environment, last_signed_at) values
    ('a1', tui, 'p', 'educator', 'trialing', 'Production', t0), ('a2', bo, 'p', 'centre_starter', 'active', 'Production', t0), ('a3', bo, 'p', 'centre_growth', 'expired', 'Production', t0), ('a4', bo, 'p', 'educator_pro', 'active', 'Sandbox', t0);

  j := public.owner_app(t0);
  assert j->'phones' = '{"d7":1,"d28":2,"ever":2}', '2 each phone once, on the day of its first: ' || (j->'phones');
  assert j->'stories' = '{"d7":1,"d28":3,"ever":3}', '3 ours, the website''s and tomorrow''s left out: ' || (j->'stories');
  assert j->'people' = '{"d7":1,"d28":2,"ever":2}', '4 ' || (j->'people');
  assert j->'joined' = '{"d7":1,"d28":1,"ever":1}', '5 ' || (j->'joined');
  assert j->'plans' = '[{"n":1,"plan":"centre_starter","status":"active"},{"n":1,"plan":"educator","status":"trialing"}]', '6 ' || (j->'plans');

  -- What is used in the app (lib/app/used.ts): people, and phones with no account, over 28 days. Ours, older ones and the website's own events with the same names are not in it.
  insert into public.page_events (event_type, session_id, user_id, path, metadata, created_at) values
    ('app_say_used', 'app-' || tui, tui, 'app', '{"app":"ios"}', t0 - interval '1 day'), ('app_say_used', 'app-' || tui, tui, 'app', '{"app":"ios"}', t0 - interval '27 days'), ('app_say_used', 'app-' || bo, bo, 'app', '{"app":"ios"}', t0),
    ('app_say_used', 'a-phone', null, 'app', '{"app":"ios"}', t0 - interval '2 days'), ('app_first_page', 'a-phone', null, 'app', '{"app":"ios"}', t0 - interval '2 days'), ('app_first_page', 'a-phone', null, 'app', '{"app":"ios"}', t0 - interval '3 days'),
    ('app_tool_opened', 'app-' || bo, bo, 'app', '{"app":"ios","tool":"threads"}', t0 - interval '2 days'),
    ('app_say_used', 'app-' || ours, ours, 'app', '{"app":"ios"}', t0 - interval '1 day'), ('app_say_used', 'app-' || bo, bo, 'app', '{"app":"ios"}', t0 - interval '29 days'), ('app_say_used', 'app-' || bo, bo, 'app', '{"app":"ios"}', t0 + interval '1 hour'),
    ('app_story_copied', 'browser', tui, '/generate', '{"how":"button"}', t0 - interval '1 day'), ('app_first_story_done', 'run-1', tui, '/ios/write', '{"consent":"unset"}', t0 - interval '1 day');
  j := public.owner_app(t0);
  assert j->'uses' = '[{"e":"say_used","people":3,"times":4},{"e":"first_page","people":1,"times":2},{"e":"tool_opened","people":1,"times":1}]', '6b most people first: ' || (j->'uses');
  insert into public.page_events (event_type, session_id, path, metadata, created_at) select 'app_name_' || n, 'a-phone', 'app', '{"app":"ios"}', t0 - interval '1 day' from generate_series(1, 40) n;
  assert jsonb_array_length(public.owner_app(t0)->'uses') = 30, '6c thirty at most';
  delete from public.page_events;

  begin insert into public.app_store_subscriptions (original_transaction_id, product_id, plan, status, environment, last_signed_at) values ('a5', 'p', 'free', 'active', 'Production', t0);
  exception when check_violation then refused := true; end;
  assert refused, '7 only a plan that is sold';
  assert not has_function_privilege('authenticated', 'public.owner_app(timestamptz)', 'execute') and not has_function_privilege('anon', 'public.owner_app(timestamptz)', 'execute'), '8 the server only';
  -- A plan from Apple's test shop is nobody's money: that person is there, and pays nothing anywhere on the owner's pages.
  update public.profiles set plan = 'educator_pro', subscription_status = 'active', plan_source = 'apple' where id = bo;
  update public.app_store_subscriptions set status = 'expired' where original_transaction_id = 'a2';
  update public.profiles set plan = 'educator', subscription_status = 'active', plan_source = 'apple' where id = tui;
  insert into public.centres (created_by, name, created_at) values (bo, 'Tested Kindergarten', t0 - interval '1 day');
  insert into public.stories (user_id, created_at, observations, metadata) values (bo, t0 - interval '2 hours', 'x', '{}');
  assert (public.owner_money(t0)->>'payers')::int = 1, '9 one real payer: ' || (public.owner_money(t0)->>'payers');
  j := public.owner_people(t0);
  assert (j->>'payers_total')::int = 1 and jsonb_array_length(j->'payers') = 1 and (j->'payers'->0->>'id')::uuid = tui, '10 ' || (j->'payers')::text;
  assert (public.owner_centres(t0)->'teams'->0->>'plan') = 'free', '11 the team is there, and is not a paying one: ' || (public.owner_centres(t0)->'teams')::text;
  assert position('private.owner_profiles' in pg_get_functiondef('public.owner_numbers(timestamptz,integer)'::regprocedure)) > 0 and position('private.owner_profiles' in pg_get_functiondef('public.owner_feed(timestamptz,integer)'::regprocedure)) > 0, '12 the week and what just happened go by the same';
  assert public.owner_numbers(t0) is not null and public.owner_feed(t0) is not null, '13 and still answer';
  -- The same person buys for real: from then on they pay.
  update public.app_store_subscriptions set status = 'active' where original_transaction_id = 'a2';
  assert (public.owner_money(t0)->>'payers')::int = 2, '14 a real plan beside a test one counts';
  assert not has_table_privilege('authenticated', 'private.owner_profiles', 'select') and not has_table_privilege('anon', 'private.owner_profiles', 'select'), '15 the server only';

  -- The address on a profile is written by us. Everything else a person may write still works (profile_billing_guard.test.sql, app_people.test.sql).
  assert pg_temp.as_somebody(format('update public.profiles set email = ''moana@example.nz'' where id = %L', tui)) = 'refused', '16 nobody gives themselves another address';
  assert pg_temp.as_somebody(format('update public.profiles set full_name = ''Tui'', email = email where id = %L', tui)) = 'allowed', '17 the same address again is no change';
  update public.profiles set email = 'new@app.test' where id = tui;
  assert (select email from public.profiles where id = tui) = 'new@app.test', '18 the server still can (lib/auth/prove-address.ts)';
  assert (select 'search_path=""' = any (proconfig) from pg_proc where oid = 'private.guard_profile_self_update()'::regprocedure), '19 the guard keeps its pinned search path';
  raise notice 'ALL PASSED: app_owner';
end $$;
