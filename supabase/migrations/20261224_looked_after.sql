-- Looked after (24 Dec 2026, lane F of the January build). Two additions; nothing
-- is dropped or rewritten, and it is safe to run twice.
--
-- 1. stripe_webhook_events.decline_reason: the bank's short code for why a card
--    payment did not go through (insufficient_funds, expired_card...). Five of
--    the nine paying educators had one refused in December and the reason was
--    never kept. A code only: never a card number, a name or a bank.
-- 2. educator_care: what each educator asked to be reminded of, and which quiet
--    lines they have already been shown, so nothing is said twice.
--      writing_*          "My writing day": the day, the hour and the time zone
--                         they chose, whether they want the email, and how many
--                         reminders in a row had no story after them.
--      writing_waved_at   they closed the offer of a writing day.
--      monday_*           the leader's Monday email: off, and the last one sent.
--      thanks             milestones already said: {"25":"2027-01-11"}.
--      regular_asked_on   the day the "regular free educator" line last came up
--                         (once a month at most).
--    One row a person, deleted with the account. No child, no note, no address.
--    Read and written by the server only (row level security on, no policies).

alter table public.stripe_webhook_events add column if not exists decline_reason text;

create table if not exists public.educator_care (
  user_id uuid primary key references auth.users(id) on delete cascade,
  writing_day text check (writing_day in ('mon','tue','wed','thu','fri','sat','sun')),
  writing_hour smallint check (writing_hour between 6 and 12),
  writing_zone text check (char_length(writing_zone) <= 64),
  writing_email boolean not null default false,
  writing_set_at timestamptz,
  writing_sent_at timestamptz,
  writing_unanswered smallint not null default 0,
  writing_rested_at timestamptz,
  writing_waved_at timestamptz,
  monday_off_at timestamptz,
  monday_sent_at timestamptz,
  thanks jsonb not null default '{}'::jsonb,
  regular_asked_on date,
  updated_at timestamptz not null default now()
);

create index if not exists educator_care_writing_day_idx
  on public.educator_care (writing_day) where writing_email;

alter table public.educator_care enable row level security;
revoke all on table public.educator_care from public, anon, authenticated;
grant all on table public.educator_care to service_role;
