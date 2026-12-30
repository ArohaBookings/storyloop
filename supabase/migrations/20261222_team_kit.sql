-- The first-team kit (22 Dec 2026, switch TEAM_KIT_ON). Two small columns,
-- both optional, so every row and every older reader carries on as before.
--
-- 1. centres.start_code: the short code on the start link a leader opened
--    (storyloop.space/start-team?from=<code>), so the owner can see which
--    message a team came from. A code we choose, never a name or an address.
-- 2. centre_invites.invitee_name: the first name the leader typed beside the
--    address, so her list says "Aroha, waiting" and not only an address.
--    First name only; it goes when the centre is deleted, with the invitation.
--
-- Safe to run twice. Nothing is dropped or rewritten.

alter table public.centres add column if not exists start_code text;
alter table public.centre_invites add column if not exists invitee_name text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'centres_start_code_shape') then
    alter table public.centres add constraint centres_start_code_shape
      check (start_code is null or start_code ~ '^[a-z0-9][a-z0-9-]{1,23}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'centre_invites_invitee_name_length') then
    alter table public.centre_invites add constraint centre_invites_invitee_name_length
      check (invitee_name is null or char_length(invitee_name) between 1 and 40);
  end if;
end $$;
