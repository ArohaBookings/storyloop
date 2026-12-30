/**
 * How the owner's page says a number: plain words, the count always beside the
 * share, and "within normal" for a change that luck alone would make. Pure.
 */

const TZ = "Pacific/Auckland";
const DAY = 86_400_000;

export const nzd = (value: number) => `NZ$${Math.round(value).toLocaleString("en-NZ")}`;
/** Money small enough that cents-worth matters ("about NZ$0.40 a month"). */
export const smallNzd = (value: number) => (value >= 10 ? nzd(value) : `NZ$${value.toFixed(value < 1 ? 2 : 1)}`);
export const charged = (cents: number | null, currency: string | null) =>
  cents == null ? "not charged yet" : `${(currency ?? "nzd").toLowerCase() === "aud" ? "A$" : "NZ$"}${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;

export const count = (n: number) => n.toLocaleString("en-NZ");
export const things = (n: number, one: string, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`;
export const people = (n: number) => things(n, "person", "people");

/** "9 of 13 (69%)": never a share without its count; no percentage under ten, where it misleads. */
export function share(part: number, whole: number) {
  if (!whole) return "none yet";
  const base = `${count(part)} of ${count(whole)}`;
  return whole < 10 ? base : `${base} (${percent(part / whole)})`;
}
export const percent = (value: number) => {
  const p = value * 100;
  return `${p === 0 || p >= 10 ? Math.round(p) : p.toFixed(1)}%`;
};

export const day = (iso: string | number | Date | null | undefined, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
  iso == null ? "no date" : new Intl.DateTimeFormat("en-NZ", { timeZone: TZ, ...options }).format(new Date(iso));
export const clock = (iso: string | null | undefined) => (iso ? new Intl.DateTimeFormat("en-NZ", { hour: "numeric", minute: "2-digit", timeZone: TZ }).format(new Date(iso)) : "");
/** A plain date ("2026-12-14") read as that day, whatever the clock. */
export const plainDay = (date: string) => new Intl.DateTimeFormat("en-NZ", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${date.slice(0, 10)}T00:00:00Z`));

const nzDate = (at: number) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(at));
/** Whole New Zealand days between two moments: "yesterday" means the day before, not 24 hours. */
export function daysBetween(fromIso: string | number, to: number) {
  return Math.round((Date.parse(nzDate(to)) - Date.parse(nzDate(typeof fromIso === "number" ? fromIso : Date.parse(fromIso)))) / DAY);
}
export function ago(iso: string | null | undefined, now: number) {
  if (!iso) return "never";
  const days = daysBetween(iso, now);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}
/** "10:42am", "yesterday, 3:15pm", "Fri 18 Dec, 3:15pm". */
export function moment(iso: string, now: number) {
  const days = daysBetween(iso, now);
  return days <= 0 ? clock(iso) : days === 1 ? `yesterday, ${clock(iso)}` : `${day(iso, { weekday: "short", day: "numeric", month: "short" })}, ${clock(iso)}`;
}
export function until(iso: string, now: number) {
  const days = daysBetween(now, Date.parse(iso));
  return days <= 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
}

/**
 * Early childhood services close over Christmas and open again through January,
 * so a fall in those weeks is expected. Said in words because the same weeks
 * last year are not on record (tracking began in July 2026).
 */
export function seasonLine(now: number): string | null {
  const [, month, date] = nzDate(now).split("-").map(Number);
  if ((month === 12 && date >= 12) || month === 1) return "Most services are closed over Christmas and into January, so fewer people are expected. The same weeks last year are not on record to compare with.";
  return null;
}

export type Change = { kind: "few" | "normal" | "up" | "down"; words: string };

/**
 * Two counts over the same length of time. A count wobbles by about the square
 * root of itself, so a difference under 1.96 of those is what luck does one
 * week in twenty: "within normal". Under ten together says nothing either way.
 */
export function compareCounts(now: number, before: number): Change {
  if (now + before < 10) return { kind: "few", words: `${count(before)} before, too few to compare` };
  const z = Math.abs(now - before) / Math.sqrt(now + before);
  if (z < 1.96) return { kind: "normal", words: `${count(before)} before, within normal` };
  return now > before ? { kind: "up", words: `up from ${count(before)}` } : { kind: "down", words: `down from ${count(before)}` };
}

/** Two shares (9 of 13 against 7 of 20): the usual two-proportion test, and "too few" under ten on either side. */
export function compareShares(k1: number, n1: number, k2: number, n2: number): Change {
  if (n1 < 10 || n2 < 10) return { kind: "few", words: "too few to compare" };
  const pooled = (k1 + k2) / (n1 + n2);
  const spread = Math.sqrt(pooled * (1 - pooled) * (1 / n1 + 1 / n2));
  const was = percent(k2 / n2);
  if (!spread || Math.abs(k1 / n1 - k2 / n2) / spread < 1.96) return { kind: "normal", words: `${was} before, within normal` };
  return k1 / n1 > k2 / n2 ? { kind: "up", words: `up from ${was}` } : { kind: "down", words: `down from ${was}` };
}

/** The chance of k or fewer out of n if the true share were p (binomial, summed in logs so 10,000 visits is fine). */
export function chanceOfAtMost(k: number, n: number, p: number) {
  if (n <= 0 || k >= n) return 1;
  if (p <= 0) return 1;
  if (p >= 1) return 0;
  let logTerm = n * Math.log(1 - p);
  let total = Math.exp(logTerm);
  for (let i = 1; i <= k; i += 1) {
    logTerm += Math.log((n - i + 1) / i) + Math.log(p / (1 - p));
    total += Math.exp(logTerm);
  }
  return Math.min(1, total);
}
