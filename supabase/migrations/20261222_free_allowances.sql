-- Free drafts, counted one by one (22 Dec 2026).
--
-- The public statement page gives one finished draft per browser and at most
-- three per network address in 7 days; a free account gets three a month on
-- the same calendar month as its stories (lib/free-statements.ts).
-- consume_rate_limit cannot hold that: its windows are fixed blocks counted
-- from 1970, not a calendar month or the last 7 days; a failed try cannot be
-- given back; and nothing can read how many are left.
--
-- One row per draft. key_hash is a sha256 of the address or the account id,
-- never the thing itself, and a row is deleted once it no longer counts.
create table if not exists private.allowance_uses (
  id bigint generated always as identity primary key,
  scope text not null,
  key_hash text not null,
  used_at timestamptz not null default now(),
  keep_until timestamptz not null
);

create index if not exists allowance_uses_key_idx on private.allowance_uses (scope, key_hash, used_at);
create index if not exists allowance_uses_keep_until_idx on private.allowance_uses (keep_until);

revoke all on table private.allowance_uses from public, anon, authenticated;
grant all on table private.allowance_uses to postgres, service_role;
alter table private.allowance_uses enable row level security;

-- Takes one use if fewer than p_limit have been taken since p_since. use_id is
-- null when it is refused; used is the count after this call. The lock makes
-- two taps at once take turns, so they cannot both get the last one.
create or replace function public.take_allowance(
  p_scope text,
  p_key_hash text,
  p_since timestamptz,
  p_limit integer,
  p_keep_until timestamptz
)
returns table (use_id bigint, used integer) as $$
declare
  so_far integer;
  new_id bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_scope || ':' || p_key_hash, 0));

  delete from private.allowance_uses a where a.keep_until < now();

  select count(*)::integer into so_far
  from private.allowance_uses a
  where a.scope = p_scope and a.key_hash = p_key_hash and a.used_at >= p_since;

  if so_far >= p_limit then
    return query select null::bigint, so_far;
    return;
  end if;

  insert into private.allowance_uses (scope, key_hash, keep_until)
  values (p_scope, p_key_hash, p_keep_until)
  returning id into new_id;

  return query select new_id, so_far + 1;
end;
$$ language plpgsql security definer
set search_path = public, private;

create or replace function public.count_allowance(p_scope text, p_key_hash text, p_since timestamptz)
returns integer as $$
  select count(*)::integer
  from private.allowance_uses a
  where a.scope = p_scope and a.key_hash = p_key_hash and a.used_at >= p_since;
$$ language sql stable security definer
set search_path = public, private;

-- No draft came of it: the use is given back. The key must match, so an id alone removes nothing.
create or replace function public.give_back_allowance(p_use_id bigint, p_scope text, p_key_hash text)
returns void as $$
  delete from private.allowance_uses a
  where a.id = p_use_id and a.scope = p_scope and a.key_hash = p_key_hash;
$$ language sql security definer
set search_path = public, private;

revoke all on function public.take_allowance(text, text, timestamptz, integer, timestamptz) from public, anon, authenticated;
revoke all on function public.count_allowance(text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.give_back_allowance(bigint, text, text) from public, anon, authenticated;
grant execute on function public.take_allowance(text, text, timestamptz, integer, timestamptz) to postgres, service_role;
grant execute on function public.count_allowance(text, text, timestamptz) to postgres, service_role;
grant execute on function public.give_back_allowance(bigint, text, text) to postgres, service_role;
