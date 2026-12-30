import OpenAI from "openai";
import type { NextRequest } from "next/server";
import { NOTES_PHOTO_MAX_BYTES, NOTES_PHOTO_TYPES, readNotesPhoto } from "@/lib/ai/read-notes";
import { answer, refuse } from "@/lib/app/answers";
import { firstPlace, isPhone, notSentProperly, type Place } from "@/lib/app/first-gate";
import { INTERNATIONAL_FRAMEWORKS, isInternationalFramework } from "@/lib/international-frameworks";
import { STORY_FRAMEWORKS } from "@/lib/story-options";
import { hear, tidyHeard } from "@/lib/voice-words";

/**
 * "Say it" and "Photo of my notes" before there is an account (29 December
 * 2026). The website asks for a sign-in first; the app offers both on the first
 * screen. The same voice model, by the one door every voice note goes through
 * (lib/voice-words.ts), and the same photo reader. The sound and the photo are
 * held for this one request and never kept.
 */

/**
 * A note stops at four minutes, which as the app records it is just under one
 * megabyte. Longer sound costs more, anybody can send it, and packed small an hour
 * fits in two megabytes: so no more than this, and only the kind the app makes.
 */
const SOUND_MAX_BYTES = 1.25 * 1024 * 1024;
const SOUND_TYPES: readonly string[] = ["audio/mp4", "audio/m4a", "audio/x-m4a", "audio/aac"];

const getOpenAI = () => new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

async function fieldsOf(request: NextRequest): Promise<{ file: File | null; text: (key: string) => string | undefined } | null> {
  const form = await request.formData().catch(() => null);
  if (!form) return null;
  const file = form.get("file");
  return { file: file instanceof Blob && file.size > 0 ? (file as File) : null, text: (key) => { const value = form.get(key); return typeof value === "string" ? value : undefined; } };
}

/** Runs the paid part, and gives the place back when it was our own fault. The reason goes to our log, never to them. */
async function orGiveBack<T>(what: string, place: Place, sorry: string, work: () => Promise<T>): Promise<T | Response> {
  try {
    return await work();
  } catch (error) {
    console.error(`App ${what} failed:`, error instanceof Error ? error.message : "unknown");
    await place.giveBack();
    return refuse(500, "failed", sorry);
  }
}

export async function firstVoice(request: NextRequest): Promise<Response> {
  const sent = await fieldsOf(request);
  const phone = sent?.text("installId");
  const framework = sent?.text("framework");
  if (!sent?.file || !SOUND_TYPES.includes(sent.file.type) || !isPhone(phone) || !framework || !(isInternationalFramework(framework) || framework in STORY_FRAMEWORKS)) return notSentProperly();
  const { file } = sent;
  if (file.size > SOUND_MAX_BYTES) return refuse(400, "too_large", "That recording is too long. Say it in two shorter ones.");
  const prompt = isInternationalFramework(framework) ? INTERNATIONAL_FRAMEWORKS[framework].transcriptionPrompt : STORY_FRAMEWORKS[framework as keyof typeof STORY_FRAMEWORKS].transcriptionPrompt;

  const place = await firstPlace("voice", request, phone, { humanPass: sent.text("humanPass"), humanProof: sent.text("humanProof") });
  if (place instanceof Response) return place;
  const heard = await orGiveBack("first voice", place, "That did not turn into words. Your recording is kept. Try again.", () => hear(getOpenAI(), { file, prompt }));
  if (heard instanceof Response) return heard;
  const text = tidyHeard(heard.text).trim();
  // It was listened to, so it counts: there was nothing in it to hear.
  return text ? answer({ text, left: place.left }) : refuse(422, "nothing_heard", "We couldn't make out that voice note. Please try again.");
}

export async function firstPhoto(request: NextRequest, readPhoto: typeof readNotesPhoto = readNotesPhoto): Promise<Response> {
  const sent = await fieldsOf(request);
  const phone = sent?.text("installId");
  if (!sent?.file || !isPhone(phone) || !(NOTES_PHOTO_TYPES as readonly string[]).includes(sent.file.type)) return notSentProperly();
  const { file } = sent;
  if (file.size > NOTES_PHOTO_MAX_BYTES) return refuse(400, "too_large", "That photo is too large. Take it again a little further back.");

  const place = await firstPlace("photo", request, phone, { humanPass: sent.text("humanPass"), humanProof: sent.text("humanProof") });
  if (place instanceof Response) return place;
  const read = await orGiveBack("first photo", place, "We could not read that photo just now. Try again, or type the note.", async () => readPhoto({ base64: Buffer.from(await file.arrayBuffer()).toString("base64"), mimeType: file.type }));
  if (read instanceof Response) return read;
  return read ? answer({ text: read.text, unclear: read.unclear, left: place.left }) : refuse(422, "nothing_read", "We could not find any written notes in that photo. Try again in good light with the writing filling the frame, or type the note.");
}
