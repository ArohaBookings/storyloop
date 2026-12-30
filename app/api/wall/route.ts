import { NextRequest, NextResponse } from "next/server";
import { isOneChild } from "@/lib/app/one-child";
import { fold } from "@/lib/child-names";
import { createClient } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getAccessProfile } from "@/lib/supabase/profiles";
import { hasFeatureAccess } from "@/lib/plans";
import { buildWallCard, generateWallCode, isWallCode, type PublicWallCard, type ScrubReport } from "@/lib/wall-card";
import { translateWallCard } from "@/lib/wall-translate";
import { childrenInNote, isFirstName, nameOrWord } from "@/lib/whole-room";
import { COMMON_CAPITALS, GROWN_UP_NAMES, NEVER_NAMES, WORD_NAMES } from "@/lib/whole-room-words";

/**
 * Creating, publishing and revoking wall cards.
 *
 * The rule that matters: a card may only become published when the scrub report
 * STORED WITH IT says it is safe. The client is never asked and never believed,
 * because the client is the one thing an attacker controls, and "safe" here
 * means "cannot identify a child to a stranger in a corridor".
 */

export const dynamic = "force-dynamic";

const MAX_CARDS = 200;

/**
 * A name in the title that nobody has saved, "Zoe's idea". A title is never held back, so the card gets the plain heading.
 * River, Kai and Matariki are words as well: "Matariki lanterns" and "Down by the River" are about no child, "River's idea" is.
 */
const namesSomebody = (title: string) => [...title.matchAll(/\p{Lu}[\p{L}\p{M}'’ʻʼ-]+/gu)].some(({ 0: found, index }) => {
  const word = found.replace(/['’]s$/, "");
  if (!isFirstName(word) || !WORD_NAMES.has(fold(word))) return isFirstName(word);
  if (found === word && /\b(?:the|an?|our|some|more)\s+$/i.test(title.slice(0, index))) return false;
  if (index + found.length === title.length && found === word && (COMMON_CAPITALS.has(fold(word)) || NEVER_NAMES.has(fold(word)))) return false;
  return nameOrWord(title.slice(index), word) === "name";
});

/** A name that opens a line or a sentence. The scrub never flags one, because there its capital says nothing. */
const firstInSentence = (text: string) => text.split(/(?<=[.!?]["'”’]?)\s+|\n+/).flatMap((sentence) => {
  const word = /^["'“‘(]*(\p{Lu}[\p{L}\p{M}'’ʻʼ-]+)/u.exec(sentence)?.[1].replace(/['’]s$/, "");
  return word && (isFirstName(word) || GROWN_UP_NAMES.has(fold(word))) && nameOrWord(sentence.replace(/^["'“‘(]+/, ""), word) === "name" ? [word] : [];
});

function readMetadata(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

async function requireEducator() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) } as const;
  const profile = await getAccessProfile(user);
  if (!hasFeatureAccess(profile.plan, "wallCards")) {
    return { error: NextResponse.json({ error: "Wall cards are on paid plans.", feature: "wall-cards" }, { status: 403 }) } as const;
  }
  return { user, supabase } as const;
}

/** Every card the educator has, newest first. */
export async function GET() {
  const auth = await requireEducator();
  if ("error" in auth) return auth.error;

  const { data } = await auth.supabase
    .from("wall_cards")
    .select("id, code, card, scrub_report, status, expires_at, scan_count, created_at, translations")
    .eq("user_id", auth.user.id)
    .order("created_at", { ascending: false })
    .limit(MAX_CARDS);

  return NextResponse.json({ cards: data ?? [] });
}

/** Build a draft card from one of the educator's own stories. */
export async function POST(request: NextRequest) {
  const auth = await requireEducator();
  if ("error" in auth) return auth.error;

  let body: { storyId?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const storyId = typeof body.storyId === "string" ? body.storyId : null;
  if (!storyId) return NextResponse.json({ error: "Choose a story first." }, { status: 400 });

  // Through the user's own client, so row level security decides whether this
  // story is theirs. An ownership bug here would put another service's story
  // on a wall.
  const { data: story } = await auth.supabase
    .from("stories")
    .select("id, child_name, story_text, outcomes, metadata")
    .eq("id", storyId)
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (!story) return NextResponse.json({ error: "That story could not be found." }, { status: 404 });

  // EVERY name on the account, not just this story's child: a story often
  // mentions a sibling, a friend at the water trough, or a child who wandered
  // into the moment.
  const { data: children } = await auth.supabase
    .from("child_profiles")
    .select("name")
    .eq("user_id", auth.user.id);

  const metadata = readMetadata(story.metadata);
  const names = (children ?? []).map((c) => String(c.name ?? "")).filter(Boolean);
  const title = typeof metadata.storyTitle === "string" ? metadata.storyTitle : null;
  // Most children are only a name on a story, and the first word of a sentence is never flagged. So the child it is about, the
  // children the note reader finds in it (lib/whole-room.ts) and every name a sentence opens with are taken out like the saved
  // ones. One name each and never a pair, or every "and" would go too. With no saved child at all the card is held back, as it
  // always was.
  const text = typeof story.story_text === "string" ? story.story_text : "";
  const about = String(story.child_name ?? "").split(/\s+(?:and|&|\+)\s+|[,&+/]/i).map((one) => one.trim()).filter((one) => isOneChild(one, { told: !one.includes(" ") }));
  if (names.length) names.push(...about, ...childrenInNote(text, { known: names.map((name) => ({ name })) }).map((child) => child.name), ...firstInSentence(text));
  const build = buildWallCard({
    storyText: typeof story.story_text === "string" ? story.story_text : "",
    title: title && namesSomebody(title) ? null : title,
    outcomes: Array.isArray(story.outcomes) ? story.outcomes.filter((o): o is string => typeof o === "string") : [],
    dispositions: Array.isArray(metadata.learningDispositions)
      ? metadata.learningDispositions.filter((d): d is string => typeof d === "string")
      : [],
    knownNames: names,
  });

  const admin = createAdminSupabase();
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = generateWallCode();
    const { data, error } = await admin
      .from("wall_cards")
      .insert({
        user_id: auth.user.id,
        code,
        card: build.card,
        scrub_report: build.report,
        source_story_id: story.id,
        status: "draft",
      })
      .select("id, code, card, scrub_report, status, expires_at")
      .single();

    if (!error) return NextResponse.json({ card: data });
    // 23505 is a code collision, which is vanishingly rare but free to retry.
    if ((error as { code?: string }).code !== "23505") {
      console.error("Wall card create failed:", error);
      return NextResponse.json({ error: "Could not build that card." }, { status: 500 });
    }
  }
  return NextResponse.json({ error: "Could not build that card." }, { status: 500 });
}

/** Publish, revoke or renew one card. */
export async function PATCH(request: NextRequest) {
  const auth = await requireEducator();
  if ("error" in auth) return auth.error;

  let body: { id?: unknown; action?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const id = typeof body.id === "string" ? body.id : null;
  const action = body.action;
  if (!id || (action !== "publish" && action !== "revoke" && action !== "renew")) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const { data: existing } = await auth.supabase
    .from("wall_cards")
    .select("id, code, scrub_report, status")
    .eq("id", id)
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (!existing) return NextResponse.json({ error: "That card could not be found." }, { status: 404 });

  if (action === "publish") {
    // The gate. Read from the row, never from the request: a client that could
    // assert its own safety would make every check above decorative.
    const report = (existing.scrub_report ?? {}) as Partial<ScrubReport>;
    if (report.safe !== true) {
      return NextResponse.json(
        { error: "This card still has something to check.", blockers: report.blockers ?? [] },
        { status: 409 },
      );
    }
    if (!isWallCode(existing.code)) {
      return NextResponse.json({ error: "This card's code is invalid." }, { status: 409 });
    }
  }

  // Translate at publish, once. A parent at a wall should never wait for a
  // model, and a public page that called a paid API per scan would be a cost
  // attack. A failure here drops a language, never the card: the English is
  // the card itself and is always there underneath.
  let translations: Record<string, unknown> | null = null;
  if (action === "publish") {
    const { data: row } = await auth.supabase
      .from("wall_cards").select("card, translations").eq("id", id).eq("user_id", auth.user.id).maybeSingle();
    const card = row?.card as PublicWallCard | undefined;
    const existing = (row?.translations ?? {}) as Record<string, unknown>;
    if (card && Object.keys(existing).length === 0) {
      translations = await translateWallCard({
        heading: card.heading,
        body: card.body,
        dispositions: card.dispositions,
        curriculum: card.curriculum,
        tryAtHome: card.tryAtHome,
      });
    }
  }

  const patch =
    action === "publish"
      ? { status: "published" as const, revoked_at: null, ...(translations ? { translations } : {}) }
      : action === "revoke"
        ? { status: "revoked" as const, revoked_at: new Date().toISOString() }
        : { expires_at: new Date(Date.now() + 100 * 24 * 60 * 60 * 1000).toISOString() };

  const { data, error } = await auth.supabase
    .from("wall_cards")
    .update(patch)
    .eq("id", id)
    .eq("user_id", auth.user.id)
    .select("id, code, card, scrub_report, status, expires_at, scan_count, translations")
    .single();

  if (error) {
    console.error("Wall card update failed:", error);
    return NextResponse.json({ error: "Could not update that card." }, { status: 500 });
  }
  return NextResponse.json({ card: data });
}
