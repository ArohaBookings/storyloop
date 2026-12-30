/**
 * What the owner_* functions hand the page (supabase/migrations/20261223_owner_home.sql).
 * Counts, first names and ids only: no note, no story, no child's name, no address.
 */

export type PathRow = {
  part: "now" | "before"; dev: "phone" | "computer"; country: "NZ" | "AU"; lp: string;
  visits: number; met: number; tried: number; opened: number; accounts: number; met_accounts: number; tried_accounts: number;
};
export type VisitWeek = { week: string; visits: number; tried: number; opened: number; accounts: number };
export type VisitFacts = { path: PathRow[]; weeks: VisitWeek[]; since_release: Array<{ lp: string; visits: number; tried: number; accounts: number }> };

export type StepRow = { part: "now" | "before"; step: "used" | "story1" | "story3" | "price" | "pressed" | "paid"; dev: "phone" | "computer" | null; country: string | null; lp: string | null; n: number };
export type AccountFacts = {
  steps: StepRow[];
  ever: { accounts: number; paid: number; writers: number; writers_paid: number; three: number; three_paid: number; price: number; price_paid: number };
  used_in_a_day: { accounts: number; used: number };
  first_sitting: { writers: number; two: number; three: number };
  wall: { met: number; pressed: number; opened: number };
};

export type Named = { id: string; name: string };
export type MoneyFacts = {
  log_start: string | null; payers: number;
  /** Payers who wrote a story or a statement in the last 30 days. */
  writing_30: number;
  never_charged: number; nzd: number; aud: number; teams: number;
  history: Array<{ d: string; payers: number; nzd: number; aud: number }>;
  /** The last 30 days, less what was handed back in them (`refunded`, cents). */
  collected: Array<{ currency: string; charges: number; total: number; refunded?: number }>;
  first_payments: { d28: number; d30: number; d56: number; d60: number };
  new: Array<Named & { at: string }>; lost: Array<Named & { at: string }>; lost_counts: { d28: number; d56: number };
  renewals: Array<Named & { plan: string; at: string; amount: number | null; currency: string | null; last_story: string | null; last_wrote: string | null; last_here: string | null; quiet: boolean }>;
  renewals_7: { due: number; quiet: number };
  refused: {
    people: number; tries: number; unpaid: number;
    list: Array<Named & { tries: number; at: string; reason: string | null; unpaid: boolean; collected: boolean | null }>;
    unpaid_list: Array<Named & { plan: string; status: string; amount: number | null; currency: string | null }>;
  };
};

export type Payer = Named & {
  plan: string; status: string; joined: string; first_paid: string | null; renews: string | null; last_seen: string | null;
  stories: number; stories_30: number; last_story: string | null;
  /** A story or a statement; and those or any page while signed in (or /api/me, which alone is not enough). */
  last_wrote: string | null; last_here: string | null; uses: Record<string, number>;
};
export type LikelyPayer = Named & { stories: number; last_story: string; joined: string; price_seen: string | null; pressed: string | null; full_months: number };
export type PeopleFacts = {
  payers: Payer[]; payers_total: number; payers_wrote_14: number;
  signups: { d7: number; prev7: number; d7_wrote: number };
  likely: LikelyPayer[]; regular_free: number;
  price_today: Array<Named & { at: string; pressed: boolean; stories: number }>;
  stopped_at_two: Array<Named & { at: string }>;
};

export type FeatureFacts = {
  release: string | null;
  events: Array<{ e: string; first: string; people: number; people_28: number; times: number }>;
  writers: Array<{ t: string; sitting: number; total: number }>;
  room_two: number; thread_twice: number; limits: boolean[]; printables: number;
  writing_days: Array<{ due: boolean; wrote: boolean }>;
  monday: { sent: number; opened: number }; visit: { times: number; people: number }; team_three: number;
};

export type Team = Named & {
  owner_id: string; created_at: string; start_code: string | null; plan: string | null; status: string | null;
  invited: number; joined: number; last_join: string | null; written: number; checked: number;
};
export type CentreFacts = {
  teams_total: number; members: number; teams: Team[];
  links: Array<{ code: string; people: number; last: string }>;
  sent: { all: number; d28: number; opened: number; opened_28: number; answered: number; answered_28: number };
  opened_now: Array<Named & { at: string | null; answered_at: string | null }>;
};

export type JobRow = { job: string; first_ran_at: string; last_ran_at: string; last_ok: boolean; last_ok_at: string | null; last_note: string | null; runs: number };
export type HealthFacts = {
  errors: Array<{ kind: string; what: string; people: number; last: string }>;
  writer: { written: number; failed: number; failed_24h: Array<{ reason: string; n: number }>; last_failed: string | null };
  jobs: JobRow[];
  emails: { sent: number; failed: number; no_key: number; delivered: number; opened: number; bounced: number };
  speed: Array<{ dev: string; loads: number; p75: number; slow: number }>;
  payments: { failed: number; stuck: number };
};

/** One source of numbers: what it said and when, or that it could not be read. One failing never stops the others. */
export type Read<T> = { ok: true; data: T; at: string } | { ok: false; error: string };
