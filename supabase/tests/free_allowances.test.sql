-- Free drafts counted one by one (20261222_free_allowances.sql).
-- Every case raises on failure; the final NOTICE only prints if all pass.
do $$
declare
  r record;
  first_id bigint;
  month timestamptz := date_trunc('month', now());
  later timestamptz := now() + interval '62 days';
begin
  delete from private.allowance_uses;

  select * into r from public.take_allowance('s', 'a', month, 3, later);
  assert r.use_id is not null and r.used = 1, format('1 first use: got %s, %s', r.use_id, r.used);
  first_id := r.use_id;
  perform public.take_allowance('s', 'a', month, 3, later);
  select * into r from public.take_allowance('s', 'a', month, 3, later);
  assert r.use_id is not null and r.used = 3, format('2 third use allowed: got %s, %s', r.use_id, r.used);
  select * into r from public.take_allowance('s', 'a', month, 3, later);
  assert r.use_id is null and r.used = 3, format('3 fourth refused and not counted: got %s, %s', r.use_id, r.used);
  assert public.count_allowance('s', 'a', month) = 3, '4 the count reads three';

  -- Someone else, and another allowance, are not touched.
  assert public.count_allowance('s', 'b', month) = 0 and public.count_allowance('other', 'a', month) = 0, '5 counts are kept apart';

  -- Given back: only with the right key.
  perform public.give_back_allowance(first_id, 's', 'b');
  assert public.count_allowance('s', 'a', month) = 3, '6 the wrong key gives nothing back';
  perform public.give_back_allowance(first_id, 's', 'a');
  assert public.count_allowance('s', 'a', month) = 2, '7 a failed try is given back';

  -- A new month, or a week that has passed: old uses stop counting.
  update private.allowance_uses set used_at = now() - interval '8 days' where scope = 's';
  assert public.count_allowance('s', 'a', now() - interval '7 days') = 0, '8 older than the window does not count';

  -- Tidied once it no longer counts for anything.
  update private.allowance_uses set keep_until = now() - interval '1 minute' where scope = 's';
  perform public.take_allowance('t', 'c', month, 1, later);
  assert (select count(*) from private.allowance_uses where scope = 's') = 0, '9 expired rows are deleted';

  -- Nobody but the server may call these.
  assert not has_function_privilege('anon', 'public.take_allowance(text, text, timestamptz, integer, timestamptz)', 'execute')
    and not has_function_privilege('authenticated', 'public.count_allowance(text, text, timestamptz)', 'execute')
    and not has_function_privilege('authenticated', 'public.give_back_allowance(bigint, text, text)', 'execute'), '10 server only';

  delete from private.allowance_uses;
  raise notice 'all 10 checks passed';
end $$;
