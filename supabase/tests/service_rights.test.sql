-- Every table the server needs is given to it in so many words (30 December 2026).
--
-- Supabase used to hand each new table in "public" to service_role by itself, and has
-- said that it stops. A table the server may not read would fail every checkout and
-- every Stripe message that writes a plan (lib/app-store/, lib/stripe-profile-sync.ts),
-- while the SQL editor, which is not service_role, sees nothing wrong.
do $$
declare
  t text;
  r text;
  n int := 0;
begin
  foreach t in array array[
    'private.allowance_uses', 'public.search_snapshots', 'public.search_snapshot_revisions', 'public.job_runs',
    'public.educator_care', 'public.app_store_subscriptions', 'public.app_store_events'
  ] loop
    foreach r in array array['select', 'insert', 'update', 'delete'] loop
      if not has_table_privilege('service_role', t, r) then raise exception '% may not be used by the server: %', t, r; end if;
      if has_table_privilege('anon', t, r) or has_table_privilege('authenticated', t, r) then raise exception '% is open to people: %', t, r; end if;
      n := n + 1;
    end loop;
  end loop;
  raise notice 'all % checks passed', n;
end $$;
