"use client";

import { useEffect, useRef, useState } from "react";
import { Quote } from "lucide-react";
import type { ChildWords } from "@/lib/check-my-story";
import { trackEvent } from "@/lib/analytics/track-event";
import { oncePerTab, useSeen } from "@/lib/use-seen";
import type { WORDS_KEPT_PLACES } from "@/lib/analytics/events";

/**
 * "Your words kept: N of M" (F6, 3 Dec 2026, switch WORDS_KEPT_ON). A small
 * chip beside a story: how many of the child's words in quote marks in her
 * note the story keeps word for word, and any words in quote marks in the
 * story that are not in her note. Display only: it reads the saved story and
 * the note it was written from and changes neither; there is no button that
 * rewrites anything.
 *
 * The count is lib/check-my-story.ts childWordsOf, the same rule her leader's
 * check uses. Its code is fetched only when the chip comes near the screen,
 * so a closed story in a long History costs nothing. Counted once per story
 * per tab as words_kept_shown, numbers only, never a quote.
 */
export default function WordsKept({ storyId, story, note, where }: { storyId: string; story: string; note: string; where: (typeof WORDS_KEPT_PLACES)[number] }) {
  const box = useRef<HTMLDivElement>(null);
  const near = useSeen(box, { threshold: 0, rootMargin: "300px" });
  const [words, setWords] = useState<ChildWords | null>(null);
  const [line, setLine] = useState<string | null>(null);

  useEffect(() => {
    if (!near) return;
    let live = true;
    import("@/lib/check-my-story")
      .then(({ childWordsOf, wordsKeptLine }) => {
        if (!live) return;
        const counted = childWordsOf(story, note);
        setWords(counted);
        setLine(wordsKeptLine(counted));
      })
      .catch(() => {});
    return () => { live = false; };
  }, [near, story, note]);

  const chip = useRef<HTMLDivElement>(null);
  useSeen(chip, {
    enabled: Boolean(line && words),
    onSeen: () => {
      if (!words || !oncePerTab(`sl_words_kept:${storyId}`)) return;
      trackEvent("words_kept_shown", { story_id: storyId, where, kept: words.kept, total: words.total, not_in_note: words.notInNote.length });
    },
  });

  if (!line || !words) return <div ref={box} aria-hidden="true" />;
  const all = words.kept === words.total;
  return (
    <div ref={box} className="mb-3 min-w-0">
      <div ref={chip} data-testid="words-kept" data-kept={words.kept} data-total={words.total}>
        <p
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${all ? "border-sage-200 bg-sage-50 text-sage-800" : "border-amber-200 bg-amber-50 text-amber-900"}`}
          title="Counts the child's words in quote marks in your note, two words or more. Questions for the family are not counted."
        >
          <Quote className="h-3.5 w-3.5 flex-none" aria-hidden="true" />
          {line}
        </p>
        {!all && (
          <p className="mt-1 text-xs leading-relaxed text-ink-600">
            A leader looks for the child&apos;s exact words. Check the story against your note before you share it.
          </p>
        )}
        {words.notInNote.length > 0 && (
          <p className="mt-1 text-xs leading-relaxed text-amber-900" data-testid="words-not-in-note">
            In quote marks but not in your note: {words.notInNote.slice(0, 2).map((quote) => `"${quote}"`).join(", ")}
          </p>
        )}
      </div>
    </div>
  );
}
