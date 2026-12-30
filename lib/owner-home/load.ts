import { unstable_cache } from "next/cache";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { JANUARY_EVENTS } from "@/lib/analytics/events-2027-01";
import { audToNzdRate } from "@/lib/stripe-mrr";
import { OWNER_TAG } from "./tag";
import { mergeReleases, RELEASE_ACTION, type Release } from "./releases";
import type { FeedFacts, NumbersFacts, Period } from "./numbers";
import type { SearchRow } from "./search";
import type { AccountFacts, CentreFacts, FeatureFacts, HealthFacts, MoneyFacts, PeopleFacts, Read, VisitFacts } from "./types";

/**
 * Where the owner's page gets its numbers: one database call a section, each
 * kept five minutes and each able to fail alone. A failed read is never kept,
 * so the next look tries again. POST /api/admin/refresh empties the lot.
 */

const KEEP_SECONDS = 300;
/** A slow answer is a missing number, not a page that never comes. */
const PATIENCE_MS = 8_000;

function source<T>(name: string, load: () => Promise<T>, keep = KEEP_SECONDS): () => Promise<Read<T>> {
  const kept = unstable_cache(async () => ({ data: await load(), at: new Date().toISOString() }), [`owner-home-v1:${name}`], { revalidate: keep, tags: [OWNER_TAG] });
  return async () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const patience = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("took too long")), PATIENCE_MS); });
      return { ok: true, ...(await Promise.race([kept(), patience])) };
    } catch (error) {
      const message = error instanceof Error ? error.message : "could not be read";
      console.error(`[owner-home] ${name} could not be read:`, message);
      return { ok: false, error: message };
    } finally {
      clearTimeout(timer);
    }
  };
}

async function call<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await createAdminSupabase().rpc(name, args);
  if (error) throw new Error(error.message);
  if (data == null) throw new Error("no answer");
  return data as T;
}

const readReleases = source<Release[]>("releases", async () => {
  const { data, error } = await createAdminSupabase().from("admin_audit_log").select("created_at, details").eq("action", RELEASE_ACTION).order("created_at", { ascending: false }).limit(60);
  if (error) throw new Error(error.message);
  return mergeReleases(data ?? []);
});
const readAccounts = source<AccountFacts>("accounts", () => call("owner_account_steps"));
const readPeople = source<PeopleFacts>("people", () => call("owner_people"));
const readFeatures = source<FeatureFacts>("features", () => call("owner_features", { p_events: Object.keys(JANUARY_EVENTS) }));
const readCentres = source<CentreFacts>("centres", () => call("owner_centres"));
const readHealth = source<HealthFacts>("health", () => call("owner_health"));
const readNumbers = (weeks: Period) => source<NumbersFacts>(`numbers:${weeks}`, () => call("owner_numbers", { p_weeks: weeks }))();
/** What just happened is only worth reading fresh: a minute, not five. */
const readFeed = source<FeedFacts[]>("feed", () => call("owner_feed", { p_limit: 60 }), 60);

const SEARCH_FIELDS = "day, engine, country, window_days, clicks, impressions, ctr, position, ai_clicks, right_clicks, asked, named, indexed, not_indexed";
const LISTS = "top_pages, top_queries, target_positions, waiting_pages";
const NO_LISTS = { top_pages: [], top_queries: [], target_positions: [], waiting_pages: [] };

/** The last 40 readings in full, and a year of weekly numbers without their lists. */
export async function loadSearchRows(): Promise<SearchRow[]> {
  const table = () => createAdminSupabase().from("search_snapshots");
  const [recent, weekly] = await Promise.all([
    table().select(`${SEARCH_FIELDS}, ${LISTS}`).order("day", { ascending: false }).limit(40),
    table().select(SEARCH_FIELDS).eq("engine", "google").eq("country", "ALL").eq("window_days", 7).order("day", { ascending: false }).limit(366),
  ]);
  if (recent.error || weekly.error) throw new Error((recent.error ?? weekly.error)!.message);
  const full = (recent.data ?? []) as unknown as SearchRow[];
  const key = (r: SearchRow) => `${r.day}|${r.engine}|${r.country}|${r.window_days}`;
  const have = new Set(full.map(key));
  const older = ((weekly.data ?? []) as unknown as SearchRow[]).filter((r) => !have.has(key(r))).map((r) => ({ ...r, ...NO_LISTS }));
  return [...full, ...older];
}
const readSearch = source<SearchRow[]>("search", loadSearchRows);

export type OwnerHome = {
  now: number; audToNzd: number; releases: Release[];
  visits: Read<VisitFacts>; accounts: Read<AccountFacts>; money: Read<MoneyFacts>; people: Read<PeopleFacts>;
  features: Read<FeatureFacts>; centres: Read<CentreFacts>; health: Read<HealthFacts>; search: Read<SearchRow[]>;
  numbers: Read<NumbersFacts>; feed: Read<FeedFacts[]>;
};

export async function loadOwnerHome(): Promise<OwnerHome> {
  const releasesRead = await Promise.all([readReleases(), readFeatures()]);
  const releases = releasesRead[0].ok ? releasesRead[0].data : mergeReleases([]);
  const features = releasesRead[1];
  // The January release is dated by the first real use of anything in it, so nobody types a date.
  const began = features.ok ? features.data.release : null;
  const marks = releases.map((r) => r.at);
  const [visits, accounts, money, people, centres, health, search, numbers, feed] = await Promise.all([
    source<VisitFacts>(`visits:${began ?? "none"}`, () => call("owner_visits", { p_release: began }))(),
    readAccounts(),
    source<MoneyFacts>(`money:${marks.length}:${marks.at(-1) ?? ""}`, () => call("owner_money", { p_marks: marks }))(),
    readPeople(), readCentres(), readHealth(), readSearch(), readNumbers(12), readFeed(),
  ]);
  return { now: Date.now(), audToNzd: audToNzdRate(), releases, visits, accounts, money, people, features, centres, health, search, numbers, feed };
}

/** The numbers page: the same reads, for the weeks he asked for. */
export async function loadNumbersPage(weeks: Period) {
  const [numbers, feed, search, money] = await Promise.all([readNumbers(weeks), readFeed(), readSearch(), source<MoneyFacts>("money:plain", () => call("owner_money"))()]);
  return { now: Date.now(), audToNzd: audToNzdRate(), numbers, feed, search, money };
}

/** The oldest of the numbers on the page: the time shown at the top. */
export function readAt(home: OwnerHome): string | null {
  const times = [home.visits, home.accounts, home.money, home.people, home.features, home.centres, home.health, home.search, home.numbers].flatMap((r) => (r.ok ? [r.at] : []));
  return times.sort()[0] ?? null;
}

/**
 * The first look at the page after a deploy writes that release down, so the
 * charts mark it and nobody keeps a list. Live site only.
 */
export async function noteRelease(): Promise<void> {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 40);
  if (process.env.VERCEL_ENV !== "production" || !sha) return;
  try {
    const db = createAdminSupabase();
    const { data, error } = await db.from("admin_audit_log").select("id").eq("action", RELEASE_ACTION).eq("target_id", sha).limit(1);
    if (error || data?.length) return;
    const label = (process.env.VERCEL_GIT_COMMIT_MESSAGE ?? "").split("\n")[0].trim().slice(0, 60);
    await db.from("admin_audit_log").insert({ action: RELEASE_ACTION, target_type: "deploy", target_id: sha, details: { label } });
  } catch (error) {
    console.error("[owner-home] release not noted:", error instanceof Error ? error.message : error);
  }
}
