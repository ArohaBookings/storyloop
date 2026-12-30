import type { NextRequest } from "next/server";
import { take, taken } from "@/lib/app/allowance";
import { refuse } from "@/lib/app/answers";
import { connection } from "@/lib/app/connection";
import { verifyPass } from "@/lib/auth/human-pass";
import { EMAIL_REPLY_TO } from "@/lib/email/config";
import { sendPlainEmail } from "@/lib/email/plain";
import { isStoryId } from "@/lib/following-on-server";
import { ACCOUNT_FREE_DRAFTS } from "@/lib/free-statements";
import { consumeRateLimit } from "@/lib/rate-limit";

/**
 * What one phone gets before there is an account, and what everyone together
 * can spend in a day (29 December 2026). Counted by phone: the website counts
 * by network address, two an hour, and a whole centre on one wifi has one
 * address, so the second educator to try the app would have been turned away.
 *
 * Each of these is a paid call anybody can make, and a phone's number is
 * whatever the caller says it is, so `aDay` and `newHere` together are what bounds
 * the bill: the most that all of them can ever cost in a day. A call that failed was
 * paid for as well, so it is never taken off that count (30 December). The address
 * limits stop one machine pretending to be hundreds of phones, and `fromOne` keeps
 * one person from using up everybody's day. `newHere` is for after that: when a few
 * connections have used up the day, one that has asked for fewer than three in the
 * last 24 hours still gets a place, so the door is not shut for a new educator.
 */
export const FIRST = {
  // Three on the phone, as in a free month: they are written with no account, and an account is what keeps them (Leo, 29 Dec 2026).
  story: { scope: "app-first-story", each: 3, anHour: 20, fromOne: 60, aDay: 300, newHere: 100 },
  // Enough to say or photograph each of the three again when the first try was no good.
  voice: { scope: "app-first-voice", each: 8, anHour: 40, fromOne: 40, aDay: 200, newHere: 60 },
  photo: { scope: "app-first-photo", each: 6, anHour: 40, fromOne: 20, aDay: 100, newHere: 30 },
  // Beside the three stories: who has a statement due this week looks for that first.
  statement: { scope: "app-first-statement", each: 1, anHour: 20, fromOne: 30, aDay: 100, newHere: 0 },
} as const;

/** What to say when this phone has had its share, and when there is no room for anyone. */
const WORDS: Record<keyof typeof FIRST, { used: string; busy: string }> = {
  story: { used: "Those were your 3 free stories on this phone. Make a free account to keep them and write more.", busy: "It is busy just now. A free account can write this one straight away." },
  voice: { used: "Those were your voice notes before signing in. Type this one, or sign in to say it.", busy: "It is busy just now. Type this one, or try again a little later." },
  photo: { used: "Those were your photos before signing in. Type this one, or sign in to add it.", busy: "It is busy just now. Type this one, or try again a little later." },
  statement: { used: `That was your free statement before signing in. A free account has ${ACCOUNT_FREE_DRAFTS} a month.`, busy: "It is busy just now. A free account can write this one straight away." },
};

/** Up to this many from one connection in 24 hours is somebody who is new here, or a small team on one wifi. */
const FEW = 3;
const DAY_MS = 86_400_000;
const YEAR_MS = 365 * DAY_MS;

/** The phone's own number, kept in its Keychain. It says which phone, and nothing about whose. */
export const isPhone = isStoryId;
export const notSentProperly = () => refuse(400, "invalid", "That did not send properly. Try again.");

/** The quiet check (lib/auth/human-pass.ts): once for each phone in a day, for everything here together. */
async function hasPass(phone: string, sent: { humanPass?: unknown; humanProof?: unknown }): Promise<boolean> {
  if ((await taken({ scope: "app-first-pass", key: phone, windowMs: DAY_MS })) ?? 0) return true;
  const pass = verifyPass(sent.humanPass, sent.humanProof);
  // Each pass works once: the same count the sign-up form keeps (app/api/auth/signup/route.ts).
  if (!pass.ok || !(await consumeRateLimit({ scope: "human-pass-used", key: pass.nonce, limit: 1, windowSeconds: 3 * 60 * 60 }))) return false;
  await take({ scope: "app-first-pass", key: phone, windowMs: DAY_MS, limit: 1 });
  return true;
}

export type Place = { /** After this one. */ left: number; /** When nothing came of it: the phone has its own back. The day has not, for the call was paid. */ giveBack: () => Promise<void> };

/**
 * The place this phone's story, statement, voice note or photo is made in, or the refusal
 * to send back. Taken before the model is asked, so two taps at once cannot
 * both have the last one.
 *
 * `same` is for a story or a statement: nothing about it is saved, so when the
 * answer is lost on the way the phone has used one and has nothing to show for
 * it. The same phone with the same words may have it once more that day, and it
 * costs nothing. Only a hash of the two together is kept, and only for the day.
 */
export async function firstPlace(kind: keyof typeof FIRST, request: NextRequest, phone: string, sent: { humanPass?: unknown; humanProof?: unknown }, same?: string): Promise<Place | Response> {
  const { scope, each, anHour, fromOne, newHere } = FIRST[kind];
  const words = WORDS[kind];
  // A browser says so when a page asks for another site's. The app never does; this is somebody using their visitors.
  if (request.headers.get("sec-fetch-site") === "cross-site") return refuse(403, "not_allowed", "Not allowed.");
  if (!(await hasPass(phone, sent))) return refuse(400, "human_check", "That did not go through. Try again.");

  const again = same === undefined ? null : { scope: `${scope}-again`, key: `${phone}|${same}`, windowMs: DAY_MS };
  const onceMore = again !== null && (await taken(again)) === 1;
  const mine = onceMore ? null : await take({ scope, key: phone, windowMs: YEAR_MS, limit: each });
  const given: Array<() => Promise<void>> = [];
  const giveBack = async () => { for (const back of given) await back(); };
  if (mine?.state === "taken") given.push(mine.giveBack);
  if (mine?.state === "full") return refuse(429, "first_used", words.used);
  // The counts cannot be read. The ordinary limiter would then count on each server by itself, which bounds nothing: so nothing is spent.
  if (mine?.state === "unknown") return refuse(429, "busy", words.busy);
  if (again) {
    const mark = await take({ ...again, limit: 2 });
    if (mark.state === "taken") given.push(mark.giveBack);
    // Two at once for the one "once more": the first of them is being written.
    if (mark.state === "full" && onceMore) return refuse(429, "busy", "That one is being written already. Give it a moment.");
  }

  // A try counts for its address whatever comes of it: a broken picture sent again and again costs the sender, not everybody.
  const from = connection(request);
  const hour = await consumeRateLimit({ scope: `${scope}-address`, key: from, limit: anHour, windowSeconds: 3600 });
  // The last 24 hours, not "until midnight" somewhere: midnight in London is one in the afternoon in New Zealand.
  const theirs = hour ? await take({ scope: `${scope}-from`, key: from, windowMs: DAY_MS, limit: fromOne }) : null;
  if (theirs?.state !== "taken" || !(await roomToday(kind, theirs.used <= FEW ? newHere : 0))) {
    await giveBack();
    return refuse(429, "busy", words.busy);
  }
  const used = mine === null ? (await taken({ scope, key: phone, windowMs: YEAR_MS })) ?? 1 : mine.state === "taken" ? mine.used : 1;
  return { left: Math.max(each - used, 0), giveBack };
}

/** One of the day's places for everybody, or else of the few kept for who is new here. Never given back. No answer is no room. */
async function roomToday(kind: keyof typeof FIRST, newHere: number): Promise<boolean> {
  const { scope, aDay } = FIRST[kind];
  const all = await take({ scope: `${scope}-all`, key: "everybody", windowMs: DAY_MS, limit: aDay });
  if (all.state === "taken" && all.used === Math.ceil(aDay / 2)) await halfGone(kind, all.used, aDay);
  if (all.state !== "full" || !newHere) return all.state === "taken";
  return (await take({ scope: `${scope}-new`, key: "everybody", windowMs: DAY_MS, limit: newHere })).state === "taken";
}

/** So that a very good day, or somebody trying to spoil one, is known before new educators are told it is busy. */
async function halfGone(kind: keyof typeof FIRST, used: number, aDay: number): Promise<void> {
  const what = { story: "first stories", voice: "first voice notes", photo: "first photos of notes", statement: "first statements" }[kind];
  if (!(await consumeRateLimit({ scope: "app-first-half-told", key: kind, limit: 1, windowSeconds: 86_400 }))) return;
  await sendPlainEmail({
    to: process.env.ADMIN_EMAIL?.trim() || EMAIL_REPLY_TO,
    type: "app_first_half",
    subject: `Half of today's ${what} in the app are used`,
    title: "Half of the day is used",
    preview: `${used} of ${aDay} in the last 24 hours.`,
    lines: [
      `People with no account yet have used ${used} of ${aDay} ${what} in the last 24 hours.`,
      "At the end of it a few places are kept for connections that are new here. After those a new educator reads that it is busy and is asked to sign in. Nobody with an account is touched.",
      "Many new people is good news: the number can be raised (lib/app/first-gate.ts). If they all come from a few places, it is somebody trying to spoil it.",
    ],
  }).catch((error) => console.error("App: the owner was not told that half of a day is used:", error instanceof Error ? error.message : "unknown"));
}
