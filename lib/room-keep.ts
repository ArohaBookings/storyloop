/**
 * The sorted notes and where they are up to, kept in this browser (22 December
 * 2026, WHOLE_ROOM_ON), so a phone call, a closed laptop or a checkout loses
 * nothing. For this account only, for 7 days after they were last used, and
 * gone when the stories are finished, cleared, or the educator signs out.
 * Nothing here is sent anywhere: /privacy and /data-sheet say so.
 *
 * What is read back is never trusted as it stands: anything out of shape, too
 * old, or another account's is nothing at all.
 */
import type { Run, RunItem } from "@/lib/room-run";
import type { Room } from "@/lib/room-sort";

export const ROOM_KEEP_DAYS = 7;
const KEEP_MS = ROOM_KEEP_DAYS * 86_400_000;
const KEY = "storyloop_room:";
/** This tab had the room open, so a refresh goes straight back to it. */
const OPEN_KEY = "storyloop_room_open";
const MAX_CHARS = 400_000;

export type RoomPlace = "box" | "tab" | "group" | "visit";
/** The page's own choices when Write was pressed (tone, framework and the rest), sent with every story of the room. */
export type RoomSettings = Record<string, string | number | boolean | string[]>;

export type KeptRoom = {
  v: 1;
  user: string;
  savedAt: number;
  sortedAt: number;
  place: RoomPlace;
  /** How the notes were put in, as /api/generate records it. */
  method: string;
  /** The notes as they were put in, so "Back to my notes" has them after a refresh too. */
  note: string;
  /** The made-up example: said on every screen, and it never uses up free stories by itself. */
  example: boolean;
  settings: RoomSettings;
  source: "ai" | "rules" | "mixed";
  room: Room;
  run: Run | null;
};

export const keptAsText = (kept: KeptRoom) => JSON.stringify(kept);

const isText = (value: unknown): value is string => typeof value === "string";
const isObject = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const STATUSES = new Set(["waiting", "writing", "written", "failed", "kept"]);

/** A kept room as it may be trusted, or null. One that was being written when the page closed goes back to waiting. Pure. */
export function readKept(text: string | null, user: string, now: number): KeptRoom | null {
  if (!text || text.length > MAX_CHARS) return null;
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return null; }
  if (!isObject(raw) || raw.v !== 1 || raw.user !== user || !user) return null;
  const savedAt = typeof raw.savedAt === "number" ? raw.savedAt : 0;
  if (savedAt <= 0 || savedAt > now + 60_000 || now - savedAt > KEEP_MS) return null;
  const room = raw.room;
  if (!isObject(room) || !Array.isArray(room.lines) || !Array.isArray(room.children)) return null;
  const linesOk = room.lines.every((line) => isObject(line) && isText(line.id) && isText(line.text) && Array.isArray(line.to) && line.to.every(isText) && (line.guess === undefined || (Array.isArray(line.guess) && line.guess.every(isText))) && typeof line.block === "number" && typeof line.row === "number");
  const childrenOk = room.children.every((child) => isObject(child) && isText(child.key) && isText(child.name) && isText(child.extra) && Array.isArray(child.spellings) && child.spellings.every(isText));
  if (!linesOk || !childrenOk || room.children.length === 0) return null;
  let run: Run | null = null;
  if (isObject(raw.run) && Array.isArray(raw.run.items)) {
    if (!raw.run.items.every((item) => isObject(item) && isText(item.key) && isText(item.name) && isText(item.note) && STATUSES.has(String(item.status)))) return null;
    const items = (raw.run.items as RunItem[]).map((item): RunItem => (item.status === "writing" ? { ...item, status: "waiting" } : item));
    run = { items, viewing: isText(raw.run.viewing) ? raw.run.viewing : items.find((item) => !item.checked)?.key ?? null, beganAt: typeof raw.run.beganAt === "number" ? raw.run.beganAt : savedAt };
  }
  return {
    v: 1, user, savedAt,
    sortedAt: typeof raw.sortedAt === "number" ? raw.sortedAt : savedAt,
    place: raw.place === "box" || raw.place === "group" || raw.place === "visit" ? raw.place : "tab",
    method: isText(raw.method) ? raw.method : "typed",
    note: isText(raw.note) ? raw.note : "",
    example: raw.example === true,
    settings: isObject(raw.settings) ? (raw.settings as RoomSettings) : {},
    source: raw.source === "ai" || raw.source === "mixed" ? raw.source : "rules",
    room: { ...(room as unknown as Room), changes: Array.isArray(room.changes) ? (room.changes as Room["changes"]) : [] }, run,
  };
}

function store(kind: "local" | "tab"): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

/** Keep the room as it stands now. False when this browser will not store it: the page still works. */
export function keepRoom(kept: KeptRoom): boolean {
  try {
    const at = store("local");
    if (!at) return false;
    at.setItem(KEY + kept.user, keptAsText(kept));
    return true;
  } catch {
    return false;
  }
}

/** This account's kept room, if there is one to go back to. Anyone else's in this browser is cleared: a shared laptop never holds two people's notes. */
export function keptRoom(user: string, now = Date.now()): KeptRoom | null {
  try {
    const at = store("local");
    if (!at || !user) return null;
    for (const key of Object.keys(at)) if (key.startsWith(KEY) && key !== KEY + user) at.removeItem(key);
    const kept = readKept(at.getItem(KEY + user), user, now);
    if (!kept) at.removeItem(KEY + user);
    return kept;
  } catch {
    return null;
  }
}

/** Gone: finished, cleared, or signed out (called with no account from both sign-out buttons). */
export function forgetRooms(user?: string) {
  try {
    const at = store("local");
    for (const key of Object.keys(at ?? {})) if (key.startsWith(KEY) && (!user || key === KEY + user)) at?.removeItem(key);
    store("tab")?.removeItem(OPEN_KEY);
  } catch {
    /* nothing kept, nothing to clear */
  }
}

/** Remembered for this tab only: a refresh in the middle goes straight back in, a new visit gets one quiet line. */
export function markRoomOpen(open: boolean) {
  try {
    if (open) store("tab")?.setItem(OPEN_KEY, "1");
    else store("tab")?.removeItem(OPEN_KEY);
  } catch {
    /* the quiet line is there instead */
  }
}

export function roomWasOpen(): boolean {
  try {
    return store("tab")?.getItem(OPEN_KEY) === "1";
  } catch {
    return false;
  }
}
