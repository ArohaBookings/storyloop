import OpenAI from "openai";
import type { NextRequest } from "next/server";
import { answer, refuse } from "@/lib/app/answers";
import type { AppPerson } from "@/lib/app/guard";
import { billingBlockPayload, isBillingBlocked } from "@/lib/billing-access";
import { INTERNATIONAL_FRAMEWORKS, isInternationalFramework, normalizeAnyFramework } from "@/lib/international-frameworks";
import { consumeRateLimit } from "@/lib/rate-limit";
import { cleanRoomNames, namesHint, unsureWords } from "@/lib/room-mode";
import { STORY_FRAMEWORKS, normalizeFramework } from "@/lib/story-options";
import { hear, tidyHeard } from "@/lib/voice-words";

/**
 * "Say it" in the iPhone app, for somebody signed in (30 December 2026). The website has a route of its own for this
 * (app/api/transcribe), and until the January website is live that one keeps the older voice model. What Leo tried on his
 * phone and called right is the newer one, so the app asks here: the same model and the same tidying as a first note with no
 * account (lib/voice-words.ts), the same hint for the country and the same allowance as the website's route.
 * The sound is held for this one request and never kept.
 */
/**
 * The app cuts a recording at four and a half minutes, and a note about the whole room at a little over one: about one megabyte
 * and a third of one as it records, more when the phone has to pack it another way. Longer sound costs more, and one account
 * could send it all day, so nothing longer is listened to.
 */
const MAX_BYTES = 5 * 1024 * 1024;
const ROOM_MAX_BYTES = 2 * 1024 * 1024;
/** What one account can ask for in 24 hours, over the allowance by the hour: far more than a day of writing, and an end to the bill. */
const A_DAY = { note: 100, room: 300 };
const getOpenAI = () => new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

export async function voiceToWords(request: NextRequest, { user, profile }: AppPerson): Promise<Response> {
  if (isBillingBlocked(profile)) return answer({ ...billingBlockPayload(profile), code: "billing" }, 402);
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!form || !file || typeof file === "string" || file.size === 0) return refuse(400, "invalid", "The recording was empty. Please try again.");
  // A note about the whole room comes in pieces of about a minute, so it has an allowance of its own.
  const room = form.get("mode") === "room";
  if (file.size > (room ? ROOM_MAX_BYTES : MAX_BYTES)) return refuse(400, "too_large", "That recording is too long. Say it in two shorter ones.");
  const allowed = await consumeRateLimit(
    room
      ? { scope: "room-transcription", key: user.id, limit: 90, windowSeconds: 60 * 60 }
      : { scope: "voice-transcription", key: user.id, limit: 30, windowSeconds: 60 * 60 },
  ) && await consumeRateLimit({ scope: room ? "app-room-voice-day" : "app-voice-day", key: user.id, limit: room ? A_DAY.room : A_DAY.note, windowSeconds: 24 * 60 * 60 });
  if (!allowed) return refuse(429, "too_many", "That is a lot of voice notes in one hour. Try again soon, or type it.");

  const sent = form.get("framework");
  const wanted = typeof sent === "string" ? sent : profile.story_preferences.defaultFramework;
  const abroad = normalizeAnyFramework(wanted);
  const hint = isInternationalFramework(abroad) ? INTERNATIONAL_FRAMEWORKS[abroad].transcriptionPrompt : STORY_FRAMEWORKS[normalizeFramework(wanted)].transcriptionPrompt;
  const given = form.get("names");
  const names = room ? cleanRoomNames(typeof given === "string" ? given : "") : [];

  let heard: Awaited<ReturnType<typeof hear>>;
  try {
    heard = await hear(getOpenAI(), room ? { file, prompt: `${hint}${namesHint(names)}`, howSure: true } : { file, prompt: hint });
  } catch (error) {
    console.error("App voice failed:", error instanceof Error ? error.message : "unknown");
    return refuse(500, "failed", "That did not turn into words. Your recording is kept. Try again.");
  }
  const text = tidyHeard(heard.text, names).trim();
  // A quiet minute in a long note is normal: it comes back empty, not as a mistake.
  if (room) return answer({ text, unsure: unsureWords(heard.logprobs) });
  return text ? answer({ text }) : refuse(422, "nothing_heard", "We couldn't make out that voice note. Please try again.");
}
