import { TEAM_KIT_ON } from "@/lib/build-switches";

/**
 * The first-team kit (22 Dec 2026, switch TEAM_KIT_ON). No centre has ever
 * paid. From January Leo writes to owners one at a time, and when one says yes
 * the start must need no help: one link, one form, one pasted list.
 *
 * Every file of the kit asks teamKitOn(), so the switch is read in one place.
 */
export const teamKitOn = (): boolean => TEAM_KIT_ON;

/** Where /join keeps an invitation in this tab while somebody signs up; signup sends it so a team on one wifi is not refused (lib/invited-signup.ts). */
export const INVITE_TOKEN_KEY = "storyloop-centre-invite-token";

export const TEAM_START_PATH = "/start-team";

/**
 * The code on the link: which message a team came from. Two to 24 small
 * letters, numbers or dashes, chosen by us (never a person's or a centre's
 * name). Anything else is dropped, never guessed at. Pure.
 */
export function cleanStartCode(value: unknown): string | null {
  const code = typeof value === "string" ? value.trim().toLowerCase() : "";
  return /^[a-z0-9][a-z0-9-]{1,23}$/.test(code) ? code : null;
}

export function teamStartHref(code: string | null | undefined, extra: Record<string, string> = {}): string {
  const params = new URLSearchParams(extra);
  const clean = cleanStartCode(code);
  if (clean) params.set("from", clean);
  const query = params.toString();
  return query ? `${TEAM_START_PATH}?${query}` : TEAM_START_PATH;
}

/** Whether a same-site address is the start link (with or without its code). Pure. */
export function isTeamStart(path: string | null | undefined): boolean {
  return teamKitOn() && typeof path === "string" && path.split(/[?#]/)[0].replace(/\/+$/, "") === TEAM_START_PATH;
}

/**
 * The centre's name and the code, kept on this device for a day: through
 * Google, a sign-in, or the checkout page, so nobody types the name twice.
 */
export const TEAM_START_STORAGE_KEY = "storyloop_team_start";
export type TeamStart = { centreName: string; code: string | null };

export function teamStartValue(start: TeamStart, now = Date.now()): string {
  return JSON.stringify({ centreName: start.centreName.trim().slice(0, 120), code: cleanStartCode(start.code), at: now });
}

export function readTeamStart(raw: string | null | undefined, now = Date.now()): TeamStart | null {
  try {
    const kept = JSON.parse(raw ?? "") as { centreName?: unknown; code?: unknown; at?: unknown };
    if (typeof kept.at !== "number" || now - kept.at > 86_400_000 || now < kept.at - 60_000) return null;
    return { centreName: typeof kept.centreName === "string" ? kept.centreName.slice(0, 120) : "", code: cleanStartCode(kept.code) };
  } catch {
    return null;
  }
}

/** An invited person's first name as the leader typed it: letters, short, or null. Pure. */
export function cleanInviteeName(value: unknown): string | null {
  const name = typeof value === "string" ? value.replace(/[<>"\p{C}]/gu, "").replace(/\s+/g, " ").trim().slice(0, 40).trim() : "";
  return /\p{L}/u.test(name) && !name.includes("@") ? name : null;
}

/**
 * The leader's first steps on /centre, ticked by what has really happened,
 * never by a tap. Shown once somebody is invited, gone when all four are done.
 */
export type TeamFacts = { invited: boolean; joined: boolean; written: boolean; checked: boolean; sharing: boolean };
export type TeamStep = { key: "invited" | "joined" | "written" | "checked"; label: string; done: boolean };

export function teamSteps(facts: TeamFacts): { steps: TeamStep[]; next: TeamStep["key"]; help: string } | null {
  if (!facts.invited && !facts.joined) return null;
  const steps: TeamStep[] = [
    { key: "invited", label: "Your team is invited", done: true },
    { key: "joined", label: "The first person joins", done: facts.joined },
    { key: "written", label: "They write their first story", done: facts.written },
    { key: "checked", label: "You check a story", done: facts.checked },
  ];
  const next = steps.find((step) => !step.done)?.key;
  if (!next) return null;
  const help = {
    invited: "",
    joined: "They tap the button in the email you sent. If they cannot find it, tap Send again beside their name, or send them their link.",
    written: "Ask one person to write two or three lines about one child today. StoryLoop drafts the story and they check it.",
    checked: facts.sharing
      ? "Somebody shares their stories with you. Open team stories and read one with its note beside it."
      : "Ask them to turn on sharing on their Centre page, or to tap Send this story to your leader under a story. Either way they choose.",
  }[next];
  return { steps, next, help };
}
