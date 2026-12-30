-- The iPhone app's money and deletion (20261229_app_people.sql), as the server and a signed-in person meet them.
-- Every case raises on failure; the final NOTICE only prints if all pass.
create or replace function pg_temp.as_person(stmt text) returns text language plpgsql as $$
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
  leaving uuid := gen_random_uuid();   -- deletes the account
  staying uuid := gen_random_uuid();   -- an educator in the leaver's centre
  inviter uuid := gen_random_uuid();   -- invited the leaver, who then paid
  newcomer uuid := gen_random_uuid();  -- invited by the inviter, never paid
  stranger uuid := gen_random_uuid();  -- joined with somebody else's address, which nobody asks to prove
  team uuid; story uuid; checked uuid; send uuid; refused boolean;
begin
  insert into auth.users (id) values (leaving), (staying), (inviter), (newcomer);
  insert into public.profiles (id, email, full_name, plan, subscription_status) values
    (leaving, 'Rewa@example.nz', 'Rewa', 'educator', 'active'), (staying, 'moana@example.nz', 'Moana', 'free', 'free'),
    (inviter, 'tui@example.nz', 'Tui', 'free', 'free'), (newcomer, 'ata@example.nz', 'Ata', 'free', 'free');

  -- ---------------------------------------------------------------- who takes the money
  assert pg_temp.as_person(format('update public.profiles set plan_source = ''apple'' where id = %L', leaving)) = 'refused', '1 nobody says for themselves that Apple is paid';
  update public.profiles set plan_source = 'apple' where id = leaving;
  assert pg_temp.as_person(format('update public.profiles set plan_source = null where id = %L', leaving)) = 'refused', '2 nor takes it away';
  assert pg_temp.as_person(format('update public.profiles set last_seen_at = now() where id = %L', leaving)) = 'allowed', '3 everything they could write before still works';
  refused := false;
  begin update public.profiles set plan_source = 'cheque' where id = leaving; exception when check_violation then refused := true; end;
  assert refused, '4 the website or the App Store, nothing else';
  assert (select 'search_path=""' = any (proconfig) from pg_proc where oid = 'private.guard_profile_self_update()'::regprocedure), '5 the guard keeps its pinned search path';

  -- ---------------------------------------------------------------- what Apple told us
  insert into public.app_store_subscriptions (original_transaction_id, user_id, product_id, plan, status, environment, last_signed_at)
    values ('9000000001', leaving, 'example.educator', 'educator', 'active', 'Production', now());
  refused := false;
  begin insert into public.app_store_subscriptions (original_transaction_id, product_id, plan, status, environment, last_signed_at)
    values ('9000000002', 'example.free', 'free', 'active', 'Production', now()); exception when check_violation then refused := true; end;
  assert refused, '6 only a plan that is sold';
  assert (select bool_and(relrowsecurity) from pg_class where oid in ('public.app_store_subscriptions'::regclass, 'public.app_store_events'::regclass)), '7 row level security is on';
  assert not has_table_privilege('authenticated', 'public.app_store_subscriptions', 'select, insert, update, delete')
     and not has_table_privilege('anon', 'public.app_store_subscriptions', 'select, insert, update, delete')
     and not has_table_privilege('authenticated', 'public.app_store_events', 'select, insert, update, delete')
     and not has_table_privilege('anon', 'public.app_store_events', 'select, insert, update, delete'), '8 no browser or phone can read or write them';

  -- ---------------------------------------------------------------- what an account leaves behind
  insert into public.centres (name, created_by) values ('Kōwhai House', leaving) returning id into team;
  insert into public.centre_members (centre_id, user_id, role) values (team, leaving, 'owner'), (team, staying, 'educator');
  insert into public.centre_invites (centre_id, email, token, expires_at) values (team, 'someone@example.nz', 'token-for-their-team', now() + interval '1 day');
  insert into public.stories (user_id, content) values (staying, 'Moana''s own story');
  insert into public.stories (user_id, content) values (leaving, 'Rewa''s own story') returning id into story;
  insert into public.story_checks (story_id, user_id, token_hash, expires_at) values (story, leaving, 'hash-of-a-link', now() + interval '1 day') returning id into checked;
  insert into public.leader_emails (user_id, check_id, recipient_hash) values (leaving, checked, 'hash-of-a-leader') returning id into send;
  insert into public.email_events (email_type, user_id, recipient, metadata) values
    ('welcome', leaving, 'rewa@example.nz', '{}'), ('sign_in_link', null, 'REWA@example.nz', '{}'),
    ('leader_check', null, 'leader@example.nz', jsonb_build_object('send_id', send)), ('welcome', staying, 'moana@example.nz', '{}');
  insert into public.feedback_submissions (user_id, email, message) values (leaving, 'rewa@example.nz', 'From the app'), (null, 'rewa@example.nz', 'From before'), (staying, 'moana@example.nz', 'Somebody else''s');
  insert into public.page_events (event_type, session_id, user_id) values ('page_view', 'browser', leaving), ('role_answered', 'app-' || leaving, null), ('checkout_started', 'user:' || leaving, null), ('page_view', 'browser', staying);
  insert into public.stripe_webhook_events (event_id, type, status, user_id, amount, currency) values ('app-people-1', 'invoice.paid', 'processed', leaving, 2100, 'nzd');
  insert into public.admin_audit_log (action, target_type, target_id, details) values ('set_plan', 'user', leaving::text, '{"email": "rewa@example.nz", "plan": "educator"}'), ('set_plan', 'user', staying::text, '{"email": "moana@example.nz"}');
  insert into private.access_codes (code, target_email) values ('rewas-own', 'Rewa@example.nz'), ('open-to-all', null);
  insert into public.referrals (referrer_id, referred_user_id, referral_code, status) values (inviter, leaving, 'ABCDEFG', 'earned'), (inviter, newcomer, 'ABCDEFG', 'pending');

  assert not has_function_privilege('authenticated', 'public.forget_person(uuid, text, boolean)', 'execute')
     and not has_function_privilege('anon', 'public.forget_person(uuid, text, boolean)', 'execute'), '9 only the server can ask for this';
  perform public.forget_person(leaving, ' rewa@example.nz ', true);

  assert not exists (select 1 from public.centres where id = team) and not exists (select 1 from public.centre_members where centre_id = team)
     and not exists (select 1 from public.centre_invites where centre_id = team), '10 the centre they ran is closed, with its members and invitations';
  assert (select count(*) from public.stories where user_id = staying) = 1, '11 the team keep their own stories';
  assert (select count(*) from public.email_events) = 1 and exists (select 1 from public.email_events where user_id = staying), '12 every email to them or in their name is gone, whatever the letters looked like, and nobody else''s';
  assert (select count(*) from public.feedback_submissions) = 1, '13 so is what they wrote to us';
  assert (select count(*) from public.page_events) = 1, '14 so is what they did, under any of the three names it is kept by';
  assert (select user_id is null and amount = 2100 from public.stripe_webhook_events where event_id = 'app-people-1'), '15 the money stays in the books with no name on it';
  assert (select details = '{"plan": "educator"}'::jsonb from public.admin_audit_log where target_id = leaving::text), '16 our own log loses the address and keeps the rest';
  assert (select details ? 'email' from public.admin_audit_log where target_id = staying::text), '17 and nobody else''s';
  assert (select target_email is null and not is_active from private.access_codes where code = 'rewas-own'), '18 a code made for them is closed, not thrown open to everybody';
  assert (select coalesce(is_active, true) from private.access_codes where code = 'open-to-all'), '19 any other code is as it was';

  perform public.forget_person(leaving, 'rewa@example.nz', true);
  delete from auth.users where id = leaving;
  assert not exists (select 1 from public.profiles where id = leaving) and not exists (select 1 from public.stories where user_id = leaving)
     and not exists (select 1 from public.story_checks where id = checked), '20 asking twice does no harm, and the rest goes with the account';
  assert (select user_id is null from public.app_store_subscriptions where original_transaction_id = '9000000001'), '21 the App Store row outlives the account, with nobody''s name on it';
  assert (select count(*) from public.referrals where referrer_id = inviter and referred_user_id is null and status = 'earned') = 1, '22 the free month somebody earned by inviting them is not taken away';

  perform public.forget_person(newcomer, 'ata@example.nz', false);
  delete from auth.users where id = newcomer;
  assert not exists (select 1 from public.referrals where status = 'pending'), '23 an invitation that can never pay now is not left waiting';

  refused := false;
  begin perform public.forget_person(null, 'moana@example.nz', true); exception when others then refused := true; end;
  assert refused and exists (select 1 from public.feedback_submissions where user_id = staying), '24 with no person named, nothing is forgotten';

  -- ---------------------------------------------------------------- an address nobody proved
  insert into auth.users (id) values (stranger);
  insert into public.profiles (id, email, applied_access_code) values (stranger, 'aroha@example.nz', 'used-by-them');
  insert into public.centres (name, created_by) values ('Rātā House', staying) returning id into team;
  insert into public.centre_invites (centre_id, email, token, expires_at, accepted_at, accepted_by) values
    (team, 'aroha@example.nz', 'still-open', now() + interval '1 day', null, null), (team, 'aroha@example.nz', 'ran-out', now() - interval '1 day', null, null),
    (team, 'aroha@example.nz', 'taken-up', now() + interval '1 day', now(), stranger), (team, 'other@example.nz', 'by-another-address', now() + interval '1 day', now(), stranger);
  insert into private.access_codes (code, target_email) values ('arohas-own', 'aroha@example.nz'), ('used-by-them', 'aroha@example.nz');
  perform public.forget_person(stranger, 'aroha@example.nz', false);
  assert (select array_agg(token) from public.centre_invites where centre_id = team) = array['still-open'], '25 an invitation that may be for the address''s real owner is left for them; those this account took up, or that have run out, go';
  assert (select is_active is not false and target_email = 'aroha@example.nz' from private.access_codes where code = 'arohas-own'), '26 so is a code made for them';
  assert (select target_email is null and not is_active from private.access_codes where code = 'used-by-them'), '27 but not one this account used';

  delete from public.referrals where referrer_id = inviter; delete from public.stripe_webhook_events where event_id = 'app-people-1';
  delete from public.app_store_subscriptions; delete from public.email_events; delete from public.feedback_submissions; delete from public.page_events;
  delete from public.admin_audit_log; delete from private.access_codes; delete from auth.users where id in (staying, inviter, stranger); delete from public.centres where id = team;
  raise notice 'all 27 checks passed';
end $$;

-- A leader's address (app/data-sheet/page.tsx: "kept for about two days at most"). The log would not let it go, and nobody read the
-- error: it stayed there after it had gone from leader_emails. This starts from there and runs the file. Everything is put back.
begin;
update public.email_events set recipient = 'nobody@example.nz' where recipient is null;
alter table public.email_events alter column recipient set not null;
insert into auth.users (id) values ('00000000-0000-4000-8000-0000000000f1');
insert into public.profiles (id, email) values ('00000000-0000-4000-8000-0000000000f1', 'asked@example.test');
insert into public.stories (id, user_id, content) values ('00000000-0000-4000-8000-0000000000f2', '00000000-0000-4000-8000-0000000000f1', 'A story');
insert into public.story_checks (id, story_id, user_id, token_hash, expires_at) values
  ('00000000-0000-4000-8000-0000000000f3', '00000000-0000-4000-8000-0000000000f2', '00000000-0000-4000-8000-0000000000f1', 'hash-of-this-link', now() + interval '1 day'),
  ('00000000-0000-4000-8000-0000000000f6', '00000000-0000-4000-8000-0000000000f2', '00000000-0000-4000-8000-0000000000f1', 'hash-of-that-link', now() + interval '1 day');
insert into public.leader_emails (id, user_id, check_id, recipient, recipient_hash) values
  ('00000000-0000-4000-8000-0000000000f4', '00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000f3', null, 'forgotten'),
  ('00000000-0000-4000-8000-0000000000f5', '00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000f6', 'waiting@example.test', 'waiting');
insert into public.email_events (email_type, user_id, recipient, metadata) values
  ('leader_check', null, 'forgotten@example.test', '{"kind": "leader", "send_id": "00000000-0000-4000-8000-0000000000f4"}'),
  ('leader_check', null, 'waiting@example.test', '{"kind": "leader", "send_id": "00000000-0000-4000-8000-0000000000f5"}'),
  ('welcome', '00000000-0000-4000-8000-0000000000f1', 'asked@example.test', '{}');
\i supabase/migrations/20261229_app_people.sql
do $$
begin
  assert not exists (select 1 from public.email_events where recipient = 'forgotten@example.test'), 'an address we said was gone is still in the log';
  assert (select count(*) from public.email_events where recipient in ('waiting@example.test', 'asked@example.test')) = 2, 'nobody else''s is touched';
  assert (select count(*) from public.email_events where metadata->>'send_id' = '00000000-0000-4000-8000-0000000000f4') = 1, 'the row itself stays, so what was sent is still counted';
  -- What lib/email/leader-check.ts does when the leader opens the link.
  update public.email_events set recipient = null where metadata->>'send_id' = '00000000-0000-4000-8000-0000000000f5';
  assert not exists (select 1 from public.email_events where recipient = 'waiting@example.test'), 'and the next one goes when it should';
  raise notice 'all 4 checks of a leader''s address passed';
end $$;
rollback;
