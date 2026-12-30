import type { NextRequest } from "next/server";
import { StoryWriterUnavailableError } from "@/lib/ai/generate";
import { generateTransitionDraft, MAX_TRANSITION_NOTES, MIN_TRANSITION_NOTES, type TransitionFramework, type TransitionMode } from "@/lib/ai/transition-draft";
import { answer, refuse } from "@/lib/app/answers";
import { firstPlace, isPhone, notSentProperly } from "@/lib/app/first-gate";
import { jsonBody } from "@/lib/app/json-body";
import { asText, cut } from "@/lib/app/reading";
import { cleanFirstName, STATEMENT_FRAMEWORKS } from "@/lib/statement-from-notes";

/**
 * One transition statement or end-of-year summary before there is an account
 * (29 December 2026). The website's is by cookie, for a browser; this is by
 * phone (lib/app/first-gate.ts), and asks the same writer for the same draft
 * as POST /api/statement-from-notes does for somebody signed in.
 * tests/app-first-statement.test.ts sends one set of notes both ways and holds
 * the two together. Neither the notes nor the draft are kept.
 */
const MODES: readonly string[] = ["transition", "summary"] satisfies TransitionMode[];

export async function writeFirstStatement(request: NextRequest): Promise<Response> {
  const sent = (await jsonBody(request)) ?? {};
  if (!(STATEMENT_FRAMEWORKS as readonly unknown[]).includes(sent.framework) || !MODES.includes(sent.mode as string) || !isPhone(sent.installId)) return notSentProperly();
  const framework = sent.framework as TransitionFramework;
  const mode = sent.mode as TransitionMode;
  const notes = cut(asText(sent.notes) ?? "", MAX_TRANSITION_NOTES);
  if (notes.length < MIN_TRANSITION_NOTES) return refuse(400, "too_short", "Add a little more: two or three moments you saw this year, a few lines each.");

  // The name is not part of "the same again": a slip in it may be put right when the answer was lost.
  const place = await firstPlace("statement", request, sent.installId, sent, `${framework}|${mode}|${notes}`);
  if (place instanceof Response) return place;
  try {
    const draft = await generateTransitionDraft({ notes, childName: cleanFirstName(sent.childName), framework, mode });
    return answer({ draft, paid: false, left: place.left });
  } catch (error) {
    await place.giveBack();
    if (!(error instanceof StoryWriterUnavailableError)) throw error;
    return refuse(503, "unavailable", "The writer could not finish this one. Your free statement is still yours. Try again in a minute.");
  }
}
