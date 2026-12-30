-- The column stories.updated_at, on the live database too (found on 30 Dec 2026).
--
-- 20260524_story_history_regeneration.sql makes it, and that file never ran there. It was the only thing of all our files that
-- was missing. The website gets by without it when a story is changed or written again. It loses what it made in three
-- places: a family version, a translation and a family pack are shown once and are not there the next time. The iPhone
-- app reads and writes the column with every story, so without it not one story could be kept or opened.
--
-- Run this first, before the other files of the app. Safe to run twice.

do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'stories' and column_name = 'updated_at') then
    -- With no default yet: with one, every story there is would get this minute, and the history would call them all edited.
    alter table public.stories add column updated_at timestamptz;
    -- A story that was changed keeps the time it was changed, which the website has kept beside it all along.
    update public.stories
      set updated_at = case when metadata->>'editedAt' ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}' then (metadata->>'editedAt')::timestamptz else created_at end;
  end if;
end $$;

-- The same moment as created_at in the same insert, so a new story is not an edited one either.
alter table public.stories alter column updated_at set default now();
