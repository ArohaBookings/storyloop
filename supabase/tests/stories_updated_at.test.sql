-- The live database had no stories.updated_at on 30 December 2026. This starts from there: takes the column away, runs the
-- file, and looks at what the history would say about every story. Everything is put back at the end.
begin;
alter table public.stories drop column if exists updated_at;
alter table public.stories add column if not exists story_text text;   -- the stand-in database has none
insert into auth.users (id) values ('00000000-0000-4000-8000-0000000000e1') on conflict do nothing;
insert into public.profiles (id, email) values ('00000000-0000-4000-8000-0000000000e1', 'edited@example.test') on conflict do nothing;
insert into public.stories (user_id, story_text, created_at, metadata) values
  ('00000000-0000-4000-8000-0000000000e1', 'never changed', '2026-08-01T02:00:00.123456Z', '{}'),
  ('00000000-0000-4000-8000-0000000000e1', 'changed', '2026-08-01T02:00:00Z', '{"editedAt":"2026-08-03T04:05:06.789Z"}'),
  ('00000000-0000-4000-8000-0000000000e1', 'something else there', '2026-08-01T02:00:00Z', '{"editedAt":"yesterday"}');
\i supabase/migrations/20261221_stories_updated_at.sql
insert into public.stories (user_id, story_text) values ('00000000-0000-4000-8000-0000000000e1', 'new');
do $$
declare
  n int := 0;
begin
  if (select count(*) from public.stories where user_id = '00000000-0000-4000-8000-0000000000e1' and updated_at is null) > 0 then raise exception 'a story without a time'; end if; n := n + 1;
  if (select updated_at <> created_at from public.stories where story_text = 'never changed') then raise exception 'an old story would be called edited'; end if; n := n + 1;
  if (select updated_at <> '2026-08-03T04:05:06.789Z' from public.stories where story_text = 'changed') then raise exception 'the time it was changed is lost'; end if; n := n + 1;
  if (select updated_at <> created_at from public.stories where story_text = 'something else there') then raise exception 'what is no time was read as one'; end if; n := n + 1;
  if (select updated_at <> created_at from public.stories where story_text = 'new') then raise exception 'a new story would be called edited'; end if; n := n + 1;
  raise notice 'all % checks passed', n;
end $$;
-- Run again after somebody changed one: nothing of it is touched.
update public.stories set updated_at = '2026-12-31T00:00:00Z' where story_text = 'never changed';
\i supabase/migrations/20261221_stories_updated_at.sql
do $$ begin if (select updated_at <> '2026-12-31T00:00:00Z' from public.stories where story_text = 'never changed') then raise exception 'the second run undid a change'; end if; end $$;
rollback;
