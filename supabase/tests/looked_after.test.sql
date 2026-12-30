-- What an educator asked to be reminded of, and why a card was refused (20261224_looked_after.sql).
-- Every case raises on failure; the final NOTICE only prints if all pass.
do $$
declare
  u uuid := gen_random_uuid();
  refused boolean;
begin
  insert into auth.users (id) values (u);
  insert into public.educator_care (user_id) values (u);
  assert (select not writing_email and writing_unanswered = 0 and thanks = '{}'::jsonb from public.educator_care where user_id = u), '1 nothing is on until they ask';

  update public.educator_care set writing_day = 'mon', writing_hour = 9, writing_zone = 'Pacific/Auckland', writing_email = true where user_id = u;
  refused := false;
  begin update public.educator_care set writing_day = 'Monday' where user_id = u; exception when check_violation then refused := true; end;
  assert refused, '2 only the seven days';
  refused := false;
  begin update public.educator_care set writing_hour = 23 where user_id = u; exception when check_violation then refused := true; end;
  assert refused, '3 mornings only';

  assert (select relrowsecurity from pg_class where oid = 'public.educator_care'::regclass), '4 row level security is on';
  assert not has_table_privilege('authenticated', 'public.educator_care', 'select, insert, update, delete')
     and not has_table_privilege('anon', 'public.educator_care', 'select, insert, update, delete'), '5 no browser can read or write it';

  delete from auth.users where id = u;
  assert not exists (select 1 from public.educator_care where user_id = u), '6 it goes with the account';

  insert into public.stripe_webhook_events (event_id, type, status, decline_reason) values ('evt_looked_after', 'invoice.payment_failed', 'processed', 'expired_card');
  assert (select decline_reason from public.stripe_webhook_events where event_id = 'evt_looked_after') = 'expired_card', '7 the reason sits beside the event';
  delete from public.stripe_webhook_events where event_id = 'evt_looked_after';
  raise notice 'all 7 checks passed';
end $$;
