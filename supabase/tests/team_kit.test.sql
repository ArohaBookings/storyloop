-- The first-team kit's two columns (20261222_team_kit.sql).
-- Every case raises on failure; the final NOTICE only prints if all pass.
do $$
declare
  c uuid;
  refused boolean;
begin
  insert into public.centres (name) values ('Kit test centre') returning id into c;
  assert (select start_code from public.centres where id = c) is null, '1 a centre needs no code';
  update public.centres set start_code = 'network-07' where id = c;
  assert (select start_code from public.centres where id = c) = 'network-07', '2 a short code is kept';

  refused := false;
  begin update public.centres set start_code = 'Aroha Smith <a@b.nz>' where id = c; exception when check_violation then refused := true; end;
  assert refused, '3 anything that is not a short code is refused';

  insert into public.centre_invites (centre_id, email, token, expires_at) values (c, 'a@kit.test', 'kit-token-1', now() + interval '14 days');
  assert (select invitee_name from public.centre_invites where token = 'kit-token-1') is null, '4 an invitation needs no name';
  update public.centre_invites set invitee_name = 'Aroha' where token = 'kit-token-1';
  refused := false;
  begin update public.centre_invites set invitee_name = repeat('a', 41) where token = 'kit-token-1'; exception when check_violation then refused := true; end;
  assert refused, '5 a long name is refused';

  delete from public.centres where id = c;
  assert not exists (select 1 from public.centre_invites where token = 'kit-token-1'), '6 the name goes with the centre';
  raise notice 'all 6 checks passed';
end $$;
