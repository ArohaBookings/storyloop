import { SITE_URL } from "@/lib/email/config";
import { addDays, dayOfWeek } from "@/lib/terms";

/**
 * "My writing day" (23 December 2026, lane F, WRITING_DAY_ON).
 *
 * Writers come back about every six days, most on Mondays and Wednesdays. The
 * educator picks a day and a time; the calendar comes first because email does
 * not bring anyone back (0 of the 17 people sent "no story yet" wrote one), and
 * a calendar entry they made themselves reaches the four of five quiet payers
 * who never open the app. The email is there for whoever wants it.
 *
 * The email rules, all here and all tested: only to somebody who asked for it,
 * on their day, in their own morning, once a week at most, never on a day we
 * have already emailed them, not if they have already written that day, and it
 * rests by itself after four in a row with no story, saying so. Pure.
 */
export const WRITING_DAYS = [
  { key: "mon", label: "Monday", short: "Mon", rrule: "MO" },
  { key: "tue", label: "Tuesday", short: "Tue", rrule: "TU" },
  { key: "wed", label: "Wednesday", short: "Wed", rrule: "WE" },
  { key: "thu", label: "Thursday", short: "Thu", rrule: "TH" },
  { key: "fri", label: "Friday", short: "Fri", rrule: "FR" },
  { key: "sat", label: "Saturday", short: "Sat", rrule: "SA" },
  { key: "sun", label: "Sunday", short: "Sun", rrule: "SU" },
] as const;
export type WritingDay = (typeof WRITING_DAYS)[number]["key"];
export const WRITING_HOURS = [7, 8, 9, 10, 11] as const;
export const DEFAULT_HOUR = 9;

export const isWritingDay = (value: unknown): value is WritingDay => WRITING_DAYS.some((day) => day.key === value);
export const dayLabel = (day: WritingDay) => WRITING_DAYS.find((d) => d.key === day)!.label;
export const hourLabel = (hour: number) => `${hour}am`;
export function cleanHour(value: unknown): number {
  const hour = Number(value);
  return (WRITING_HOURS as readonly number[]).includes(hour) ? hour : DEFAULT_HOUR;
}

/** A real time zone name, or null. */
export function cleanZone(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 64 || !/^[A-Za-z][A-Za-z0-9_+\-/]*$/.test(value)) return null;
  try {
    new Intl.DateTimeFormat("en-NZ", { timeZone: value });
    return value;
  } catch {
    return null;
  }
}

/** The day, date and hour it is for them. */
export function localNow(now: Date, zone: string): { date: string; day: WritingDay; hour: number } {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const date = `${get("year")}-${get("month")}-${get("day")}`;
  return { date, day: WRITING_DAYS[(dayOfWeek(date) + 6) % 7].key, hour: Number(get("hour")) % 24 };
}

/** The first date the entry falls on: today if the time is still to come, else the next one of that day. */
export function nextWritingDate(day: WritingDay, hour: number, zone: string, now: Date): string {
  const today = localNow(now, zone);
  const index = (key: WritingDay) => WRITING_DAYS.findIndex((d) => d.key === key);
  let ahead = (index(day) - index(today.day) + 7) % 7;
  if (ahead === 0 && today.hour >= hour) ahead = 7;
  return addDays(today.date, ahead);
}

// ---- The calendar. ----

/** Where the entry and the email lead: straight to the box that takes a whole week of notes. */
export const WRITING_LINK = "/generate?room=all";
const ENTRY_TITLE = "Write learning stories";
const ENTRY_NOTE = "Bring the week's notes, messy is fine. Open StoryLoop:";
const ENTRY_MINUTES = 30;

const compact = (date: string) => date.replace(/-/g, "");
const two = (n: number) => String(n).padStart(2, "0");

/** RFC 5545: commas, semicolons and backslashes are escaped, and no line is over 75 octets (these are plain ASCII). */
const escapeIcs = (text: string) => text.replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\n/g, "\\n");
const fold = (line: string) => (line.match(/.{1,73}/g) ?? [line]).join("\r\n ");

/**
 * A weekly entry any calendar opens. The times are "floating" (no zone): 9am
 * stays 9am wherever the phone is, through daylight saving, with no time zone
 * table that older calendars get wrong. `uid` is the same for one educator
 * every time, so adding it again after changing the day replaces the first one
 * in calendars that support that.
 */
export function writingDayIcs(input: { day: WritingDay; hour: number; date: string; uid: string; now: Date }): string {
  const rrule = WRITING_DAYS.find((d) => d.key === input.day)!.rrule;
  const link = `${SITE_URL}${WRITING_LINK}`;
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//StoryLoop//Writing day//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${input.uid}@storyloop.space`,
    `DTSTAMP:${input.now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`,
    `SEQUENCE:${Math.floor(input.now.getTime() / 1000) - 1_760_000_000}`,
    `DTSTART:${compact(input.date)}T${two(input.hour)}0000`,
    `DTEND:${compact(input.date)}T${two(input.hour)}${two(ENTRY_MINUTES)}00`,
    `RRULE:FREQ=WEEKLY;BYDAY=${rrule}`,
    `SUMMARY:${escapeIcs(ENTRY_TITLE)}`,
    `DESCRIPTION:${escapeIcs(`${ENTRY_NOTE} ${link}`)}`,
    `URL:${link}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeIcs(ENTRY_TITLE)}`,
    "TRIGGER:PT0M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].map(fold).join("\r\n");
}

/** The same entry as a link that opens in Google Calendar, ready to save. */
export function googleCalendarLink(input: { day: WritingDay; hour: number; date: string; zone: string }): string {
  const rrule = WRITING_DAYS.find((d) => d.key === input.day)!.rrule;
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: ENTRY_TITLE,
    details: `${ENTRY_NOTE} ${SITE_URL}${WRITING_LINK}`,
    dates: `${compact(input.date)}T${two(input.hour)}0000/${compact(input.date)}T${two(input.hour)}${two(ENTRY_MINUTES)}00`,
    ctz: input.zone,
    recur: `RRULE:FREQ=WEEKLY;BYDAY=${rrule}`,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

// ---- The email. ----

/**
 * The cron runs every six hours (00, 06, 12 and 18 UTC), so the email cannot
 * keep to the hour they picked, and the page says "that morning" instead. These
 * hours catch exactly the runs that fall in a morning: 7am (6am in winter) in
 * New Zealand, 5am or 10am in eastern Australia, 8am in Perth.
 */
export const MORNING = { from: 5, to: 12 } as const;
/** Four in a row with no story after them: four weeks. */
export const REST_AFTER = 4;
const DAY_MS = 86_400_000;

export type WritingCare = {
  writing_day: string | null;
  writing_zone: string | null;
  writing_email: boolean;
  writing_set_at: string | null;
  writing_sent_at: string | null;
  writing_unanswered: number;
  writing_rested_at: string | null;
};
export type WritingSkip = "off" | "not_today" | "not_morning" | "just_set" | "weekly" | "wrote_today" | "mailed_today" | "resting";
export type WritingDecision = { send: false; why: WritingSkip } | { send: true; unanswered: number; last: boolean };

const time = (value: string | null | undefined) => (value ? Date.parse(value) : Number.NaN);

export function writingReminder(input: { care: WritingCare; lastStoryAt: string | null; mailedToday: boolean; now: Date }): WritingDecision {
  const { care, now } = input;
  const no = (why: WritingSkip) => ({ send: false as const, why });
  const zone = cleanZone(care.writing_zone);
  if (!care.writing_email || !isWritingDay(care.writing_day) || !zone) return no("off");
  const here = localNow(now, zone);
  if (here.day !== care.writing_day) return no("not_today");
  if (here.hour < MORNING.from || here.hour >= MORNING.to) return no("not_morning");
  const setAt = time(care.writing_set_at);
  if (Number.isFinite(setAt) && localNow(new Date(setAt), zone).date === here.date) return no("just_set");
  const sentAt = time(care.writing_sent_at);
  // Six days, not seven, so a run a few hours earlier than last week's still counts as this week's.
  if (now.getTime() - sentAt < 6 * DAY_MS) return no("weekly");
  const storyAt = time(input.lastStoryAt);
  if (Number.isFinite(storyAt) && localNow(new Date(storyAt), zone).date === here.date) return no("wrote_today");
  if (input.mailedToday) return no("mailed_today");
  // It rests until they write again, or pick a day again (which clears it).
  if (care.writing_rested_at && !(storyAt > time(care.writing_rested_at))) return no("resting");
  const unanswered = (storyAt > sentAt || !Number.isFinite(sentAt) ? 0 : care.writing_unanswered) + 1;
  return { send: true, unanswered, last: unanswered >= REST_AFTER };
}
