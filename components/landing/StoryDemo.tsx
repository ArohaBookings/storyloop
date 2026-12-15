"use client";
import { Fragment, useEffect, useRef, useState } from "react";
import { Sparkles, Loader2, Copy, Check, HelpCircle, ListChecks, Quote } from "lucide-react";
import Link from "next/link";
import GeneratingIndicator from "@/components/app/GeneratingIndicator";
import { track } from "@/lib/analytics/client";
import { trackEvent } from "@/lib/analytics/track-event";
import { demoUsedToday, frameworkFromStory, markDemoUsed, rememberNote, rememberStory } from "@/lib/keep-story";
import { heroRegionForZone } from "@/lib/hero-proofs";

const PLACEHOLDER = `For example:
• Noah (3yo) filled a bucket with damp sand
• Turned it over carefully and tapped the sides
• Built a tower beside Amelia, then swapped the spade when she asked
• Said "I'm making a castle for the dragon"
• When one side collapsed, he packed more sand around the base and tried again`;

/**
 * The example note, one tap away rather than pre-filled.
 *
 * 28 Oct 2026: the box starts empty again, the way it was in July and August.
 * Pre-filling it and writing the example on by itself (16 Sep) took real tries
 * from 7.4% of sessions to 0.5-3%, and people who try their own note sign up
 * about three times as often. Every screen still shows a real result in the
 * first screen (the proof chip on the hero photograph), so the proof did not go
 * away.
 */
const SAMPLE = `Noah (3yo) filled a bucket with damp sand, turned it over carefully and tapped the sides. He built a tower beside Amelia, then swapped the spade when she asked. He said "I'm making a castle for the dragon". When one side collapsed, he packed more sand around the base and tried again.`;

/**
 * The real draft StoryLoop wrote for the note above, exactly as the production
 * pipeline returned it in the story evaluation run of 24 September 2026
 * (scripts/story-eval: pipeline quality 100, independent judge fidelity 9/10,
 * no invented speech). Played when someone asks to see the example, or runs
 * the example note unchanged.
 *
 * Running the unchanged example does NOT call the model: it is the same note,
 * and this is the draft the model wrote for it, so a second call would cost
 * money to show the same thing. The moment the note is edited, the real writer
 * runs. That is the only thing that makes the two paths differ.
 */
const EXAMPLE_OUTPUT = `Noah’s sand castle idea

Learning Story
Noah worked carefully in the sandpit today. He filled a bucket with damp sand, turned it over, and tapped the sides before lifting it to make a tower. He built beside Amelia, sharing the space and continuing with his own plan.

When Amelia asked for the spade, Noah swapped with her. This was a small but meaningful social moment. He listened to Amelia’s request and adjusted what he was using so they could both keep playing.

Noah told us, "I'm making a castle for the dragon". His sand tower was not just a tower, it was part of an idea he was building in his mind. When one side collapsed, Noah did not stop. He packed more sand around the base and tried again, changing his method after noticing what had happened.

What learning we noticed
Noah used careful hand movements as he filled, turned, tapped, packed and rebuilt with the damp sand. He was testing how the sand held its shape and was beginning to use a practical strategy when the tower did not stay up. His dragon castle idea also showed symbolic play, with Noah using the sand structure to represent something from his imagination.

Curriculum links
This links with EYLF Outcome 4: Children are confident and involved learners. Noah tested an idea, noticed the side collapse, added more sand to the base, and tried again.

This also links with EYLF Outcome 5: Children are effective communicators. Noah shared his idea in words when he said he was making a castle for the dragon, helping us understand the story behind his building.

Where to next / Responding
We can support Noah’s sand construction by offering buckets, spades and different sized containers so he can keep testing shape, strength and balance. We can use simple language such as base, taller, damp, dry, collapse and steady as he builds, and notice the strategies he chooses when something does not work the first time.

Family link
You might notice Noah building or making stories at home too. His dragon castle idea could be a good way to talk about what he is planning before he starts creating.`;

/** The evidence the same run returned with that draft, unedited. */
const EXAMPLE_EVIDENCE: Evidence = {
  anchors: [
    "Noah filled a bucket with damp sand.",
    "He turned it over carefully and tapped the sides.",
    "He built a tower beside Amelia and swapped the spade when she asked.",
    "When one side collapsed, he packed more sand around the base and tried again.",
  ],
  checks: [
    "Confirm that the quoted words are exactly what Noah said.",
    "Check whether Amelia’s name can be included under your centre privacy practice.",
    "The exact sandpit setting and group size were not provided.",
    "No educator dialogue or response was supplied.",
  ],
};

/** Australia's example. Aotearoa, England and Ireland load theirs from lib/demo-examples.ts. */
const AU_EXAMPLE = { note: SAMPLE, story: EXAMPLE_OUTPUT, evidence: EXAMPLE_EVIDENCE };

/** How long the unchanged example "writes" for before the draft appears. */
const EXAMPLE_WRITE_MS = 2200;

type Clarify = { reason: string; questions: string[] };
type Evidence = { anchors: string[]; checks: string[] };
/** One canned example: a real note, and exactly what StoryLoop wrote from it. */
type Example = { note: string; story: string; evidence: Evidence };

function stringList(value: unknown, max = 6): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0).slice(0, max) : [];
}

function normalise(text: string) {
  return text.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * The draft, with every quote that appears word for word in the note marked.
 * Display only: the text itself is never changed. A quote that is NOT in the
 * note is left unmarked, so the highlight is a promise the note can check.
 */
function HighlightedStory({ text, note }: { text: string; note: string }) {
  const noteKey = normalise(note);
  const parts = text.split(/("[^"\n]{2,160}"|“[^”\n]{2,160}”)/g);
  return (
    <>
      {parts.map((part, index) => {
        const quoted = /^["“]/.test(part);
        if (quoted && normalise(part.slice(1, -1)) && noteKey.includes(normalise(part.slice(1, -1)))) {
          return (
            <mark key={index} className="rounded bg-sage-100 px-1 font-semibold not-italic text-sage-800" title="The child's words, exactly as the note has them">
              {part}
            </mark>
          );
        }
        return <Fragment key={index}>{part}</Fragment>;
      })}
    </>
  );
}

/** What the draft rests on, and what to check before sharing it. */
function EvidencePanel({ evidence, onOpen }: { evidence: Evidence; onOpen?: () => void }) {
  const [open, setOpen] = useState(false);
  if (!evidence.anchors.length && !evidence.checks.length) return null;
  return (
    <div className="mt-3 rounded-2xl border border-sage-200 bg-sage-50/70">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          if (!open) onOpen?.();
          setOpen(!open);
        }}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-bold text-sage-800"
        data-track="demo_evidence"
      >
        <span className="flex items-center gap-2">
          <ListChecks className="h-4 w-4 flex-none" />
          What this draft is built on, and what to check
        </span>
        <span aria-hidden="true" className="text-lg leading-none">{open ? "−" : "+"}</span>
      </button>
      {open && (
        <div className="grid gap-4 border-t border-sage-200 px-4 py-4 sm:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-sage-700">Straight from the note</p>
            <ul className="space-y-1.5 text-sm leading-relaxed text-ink-700">
              {evidence.anchors.map((item) => (
                <li key={item} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 flex-none text-sage-600" />{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-clay-700">Flagged for you to check</p>
            <ul className="space-y-1.5 text-sm leading-relaxed text-ink-700">
              {evidence.checks.map((item) => (
                <li key={item} className="flex gap-2"><HelpCircle className="mt-0.5 h-4 w-4 flex-none text-clay-600" />{item}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * `surface="guide"`: the same demo on the guides people arrive at from search.
 * Those pages already show a real note and draft (GuideProof) for their own
 * curriculum, so here the box starts empty for the reader's own note, the
 * framework is the page's (an EYLF draft on a Te Whāriki page would be wrong),
 * and there is no canned example. Measured over 60 days to 13 Oct 2026: guide
 * landings converted at 0.7% and homepage visitors who tried the demo at 6.9%,
 * but no guide reader could try it without signing up first.
 */
export default function StoryDemo({
  compact = false,
  surface = "home",
  framework,
}: {
  compact?: boolean;
  surface?: "home" | "guide";
  framework?: "NZ" | "AU" | "UK" | "IE";
}) {
  const guide = surface === "guide";
  const [input, setInput] = useState("");
  const [touched, setTouched] = useState(false);
  const [output, setOutput] = useState("");
  const [outputNote, setOutputNote] = useState("");
  const [evidence, setEvidence] = useState<Evidence>({ anchors: [], checks: [] });
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [clarify, setClarify] = useState<Clarify | null>(null);
  const [usage, setUsage] = useState(0);
  // The AI could not write this one and the basic writer did (see /api/generate).
  const [basicDraft, setBasicDraft] = useState(false);
  // The free try is used: offer to keep what they wrote rather than a dead end.
  const [limitHit, setLimitHit] = useState(false);
  const limitNotice = useRef<HTMLDivElement>(null);
  // Phones: the visitor tapped "watch it write one" above the box, so the story
  // panel moves above the box and they see it being written without scrolling.
  const [exampleFirst, setExampleFirst] = useState(false);
  // One free try per browser per day, not per page load (B5+, 25 Nov 2026): a reload gave another.
  useEffect(() => { if (demoUsedToday()) setUsage((n) => Math.max(n, 1)); }, []);

  // The example in the visitor's own curriculum (lib/demo-examples.ts). Australia's
  // is in this file; Aotearoa, England and Ireland load theirs after the page is up,
  // so the first screen carries none of it. Guides never play a canned example.
  const [example, setExample] = useState<Example>(AU_EXAMPLE);
  const regional = useRef<Promise<Example> | null>(null);
  const loadExample = () => {
    regional.current ??= (async () => {
      let region = "AU";
      try { region = heroRegionForZone(Intl.DateTimeFormat().resolvedOptions().timeZone ?? ""); } catch { /* keep Australia */ }
      if (guide || region === "AU") return AU_EXAMPLE;
      try {
        const { DEMO_EXAMPLES } = await import("@/lib/demo-examples");
        const found = DEMO_EXAMPLES[region as "NZ" | "UK" | "IE"];
        return found ? { note: found.note, story: found.story, evidence: { anchors: found.anchors, checks: found.checks } } : AU_EXAMPLE;
      } catch {
        return AU_EXAMPLE; // offline or a failed chunk: the Australian example still plays
      }
    })();
    return regional.current;
  };
  useEffect(() => {
    let live = true;
    void loadExample().then((found) => { if (live) setExample(found); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isUnchangedExample = !guide && input.trim() === example.note.trim();

  /** On a phone the story panel sits below the box: bring it to the top of the screen when it starts writing. */
  const showStoryPanel = () => {
    if (typeof window === "undefined" || window.innerWidth >= 640) return;
    window.setTimeout(() => document.getElementById(guide ? "guide-demo-story" : "demo-story")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };

  /**
   * The free try is used: show the one-button offer. It opens under the button,
   * which on a phone can be behind the keyboard. From 1 to 15 December 2026 four
   * visitors hit this and tapped the button 13 times between them, one of them 7
   * times in 40 seconds. So the keyboard is closed (only a text box is blurred,
   * never the button a keyboard user is on) and the notice is brought into view.
   */
  const showLimit = () => {
    setError("");
    setLimitHit(true);
    track("demo_limit");
    trackEvent("wall_shown", { wall: "demo" });
    if (typeof window === "undefined") return;
    const active = document.activeElement;
    if (active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement) active.blur();
    // No glide for someone who asked for less motion, as the walls inside the app do (AppLimitWall).
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(() => limitNotice.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" }), 80);
  };

  const playExample = async () => {
    const chosen = await loadExample();
    setExample(chosen);
    setInput(chosen.note); setTouched(false);
    setLoading(true); setError(""); setOutput(""); setClarify(null);
    track("demo_example_played");
    await new Promise((resolve) => setTimeout(resolve, EXAMPLE_WRITE_MS));
    setOutput(chosen.story);
    setOutputNote(chosen.note);
    setEvidence(chosen.evidence);
    setLoading(false);
  };

  const handleGenerate = async (proceedWithoutClarification = false) => {
    if (!input.trim()) {
      // An empty box. On a guide, say what to do and put them in the box. On the
      // homepage, show them one instead (10 Nov 2026): in two weeks, 8 of the 20
      // visitors who pressed this button had typed nothing, and all 8 got an
      // error where they had asked to see a story. It plays the real example,
      // costs nothing and does not use their free try.
      if (guide) {
        setError("Type a few lines about one child first.");
        document.getElementById("guide-demo-note")?.focus();
        return;
      }
      track("demo_empty_tap");
      showStoryPanel();
      await playExample();
      return;
    }

    // The unchanged example: the real draft for this exact note, shown after
    // a short write. No model call, no cost, and it does not use the free try.
    if (isUnchangedExample) {
      showStoryPanel();
      await playExample();
      return;
    }

    if (usage >= 1) {
      showLimit();
      return;
    }
    setLoading(true); setError(""); setOutput(""); setClarify(null);
    showStoryPanel();
    track("demo_started", { inputWords: input.trim().split(/\s+/).length, prefilled: !touched, surface });
    try {
      const res = await fetch("/api/generate", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          observations: input,
          ageGroup: "3-4 years",
          demo: true,
          proceedWithoutClarification,
          ...(framework ? { location: framework } : {}),
        }),
      });
      const data = await res.json();
      // The server's own limit (this hour's tries, or the day's): the same
      // one-button offer as the limit above, not an error with nowhere to go.
      if (res.status === 429) {
        showLimit();
        return;
      }
      if (!res.ok) throw new Error(data.error ?? "Something went wrong. Please try again.");
      if (data.needsClarification) {
        setClarify({
          reason: typeof data.clarificationReason === "string" && data.clarificationReason.trim()
            ? data.clarificationReason
            : "Add a little more detail so the story stays grounded in what you actually saw.",
          questions: stringList(data.clarificationQuestions, 3),
        });
        track("demo_clarification");
        return;
      }
      if (!data.story) throw new Error("No story came back. Please try again.");
      setOutput(data.story); setOutputNote(input); setUsage(usage + 1); markDemoUsed();
      // Remembered as she writes it, so any way she goes to signup carries it (lib/keep-story.ts).
      rememberStory(input, data.story, framework ?? frameworkFromStory(data.story), true);
      setBasicDraft(data.basicDraft === true);
      setEvidence({
        anchors: stringList(data.evidenceAnchors),
        checks: [...stringList(data.educatorChecks, 3), ...stringList(data.assumptions, 3)],
      });
      track("demo_completed", { storyWords: String(data.story).trim().split(/\s+/).length, surface });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
      track("demo_error", { message: e instanceof Error ? e.message.slice(0, 120) : "unknown" });
    } finally { setLoading(false); }
  };

  const keepThis = () => {
    rememberStory(outputNote, output, framework ?? frameworkFromStory(output));
    track("keep_story_clicked", { surface });
  };
  const ownDraft = Boolean(output) && !(outputNote === example.note && output === example.story);
  // B5: a new note she typed after her free try goes with her into signup.
  const newNote = touched && input.trim() !== outputNote.trim() && input.trim() !== example.note.trim() && input.trim() !== SAMPLE.trim() && input.trim().length >= 20;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(output);
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };

  const rows = compact ? 5 : 8;

  return (
    <div className={compact ? "grid min-w-0 gap-4" : "grid min-w-0 gap-5 lg:grid-cols-2"}>
      {/* 10 Nov 2026, phones only. Of 86 phone visitors in a week, 61 reached this
          box and 6 touched it: an empty box asks a tired educator to type before
          she has seen anything. The no-typing way in now comes first on a phone;
          the box for her own note is unchanged, straight underneath. */}
      {compact && !guide && !exampleFirst && !output && !loading && (
        <div className="sm:hidden" data-testid="demo-watch-first">
          <button
            type="button"
            onClick={() => { setExampleFirst(true); track("demo_example_panel", { from: "top" }); playExample(); }}
            className="btn-primary w-full justify-center py-3.5 text-base"
            data-track="demo_watch_first"
          >
            <Sparkles className="h-4 w-4" /> Watch it write one from a real note
          </button>
          <p className="mt-2 text-center text-xs text-ink-500">A few seconds, nothing to type. Or put your own note in below.</p>
        </div>
      )}

      {/* ---------------------------------------------------------- input */}
      <div className="card min-w-0 p-5 sm:p-6">
        <div className="mb-1.5 flex items-center justify-between gap-3">
          <label htmlFor={guide ? "guide-demo-note" : "demo-note"} className="label mb-0">
            Your note, as rough as you like
          </label>
          {!guide && (
            <button
              type="button"
              onClick={() => {
                if (isUnchangedExample) { setInput(""); setTouched(true); }
                else { setInput(example.note); setTouched(false); track("demo_example_loaded"); }
                setError(""); setClarify(null);
              }}
              className="-my-2 inline-flex min-h-[44px] flex-none items-center text-xs font-bold text-clay-700 hover:text-clay-900"
              data-track={isUnchangedExample ? "demo_clear_example" : "demo_use_example"}
            >
              {isUnchangedExample ? "Clear it" : "Use an example"}
            </button>
          )}
        </div>

        <textarea
          id={guide ? "guide-demo-note" : "demo-note"}
          value={input}
          onChange={(e) => { setInput(e.target.value); setTouched(true); if (clarify) setClarify(null); if (error) setError(""); }}
          rows={rows}
          placeholder={guide ? SAMPLE : PLACEHOLDER}
          className="input resize-none font-mono text-sm leading-relaxed placeholder:text-ink-300"
        />

        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-ink-500">
            {isUnchangedExample
              ? "Edit it, or run it as it is."
              : "No signup for your first try. Use a first name or initial only."}
          </p>
          <button
            onClick={() => handleGenerate()}
            disabled={loading}
            className="btn-primary w-full flex-shrink-0 text-sm sm:w-auto"
            data-track={isUnchangedExample ? "demo_run_example" : guide ? "guide_demo_run" : "demo_run_own"}
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {isUnchangedExample ? "Watch it write this" : "Write my story"}
          </button>
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-clay-200 bg-clay-50 px-3 py-2 text-xs text-clay-700">{error}</div>
        )}
        {limitHit && (
          <div ref={limitNotice} role="status" className="mt-3 scroll-mb-4 rounded-xl border border-sage-200 bg-sage-50 px-3 py-3 text-sm text-ink-800" data-testid="demo-limit">
            <p>
              {newNote
                ? "That was your free try here. Keep this note and write it in your own free account."
                : ownDraft
                  ? "That was your free try here. Keep the story you wrote and write 3 stories a month free, no card."
                  : "The free tries here are used up for now. Write 3 stories a month free in your own account, no card."}
            </p>
            <Link
              href="/signup?keep=1"
              onClick={() => {
                if (ownDraft) keepThis();
                if (newNote && rememberNote(input, [example.note, SAMPLE])) trackEvent("demo_limit_note_kept", { page: window.location.pathname });
                trackEvent("guide_limit_tap", { page: window.location.pathname, wall: "demo" });
              }}
              className="btn-primary mt-2 inline-flex px-4 py-2 text-xs"
              data-track="demo_limit_keep"
              data-testid="demo-limit-keep"
            >
              {newNote ? "Keep my note and sign up free" : ownDraft ? "Keep my story" : "Start free"}
            </Link>
          </div>
        )}
      </div>

      {/* --------------------------------------------------------- output */}
      <div id={guide ? "guide-demo-story" : "demo-story"}
           className={`story-safe card-warm relative flex min-w-0 max-w-full scroll-mt-24 flex-col overflow-hidden p-5 sm:p-6 ${exampleFirst ? "order-first sm:order-none" : ""}`}
           style={{ minHeight: compact ? 240 : 300 }}>
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <label className="section-title">Your learning story</label>
          {output && (
            <button onClick={handleCopy} className="btn-ghost px-3 py-1 text-xs">
              {copied ? <Check className="h-3.5 w-3.5 text-sage-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied" : "Copy"}
            </button>
          )}
        </div>

        {loading ? (
          <GeneratingIndicator />
        ) : clarify ? (
          <div className="flex flex-1 flex-col">
            <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-cream-50 p-5">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
                  <HelpCircle className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="font-display text-base font-bold text-ink-900">One optional detail could make this stronger</p>
                  <p className="mt-1 text-sm leading-relaxed text-ink-600">{clarify.reason}</p>
                </div>
              </div>
              {clarify.questions.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                  {clarify.questions.map((q) => (
                    <li key={q} className="flex gap-2 text-sm text-ink-700">
                      <span className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-amber-400" />
                      <span>{q}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-ink-500">Add anything you remember, or continue with what you have. This did not use your free try.</p>
                <button type="button" onClick={() => handleGenerate(true)} disabled={loading}
                        className="btn-primary flex-shrink-0 px-4 py-2 text-xs">
                  Write with what I have
                </button>
              </div>
            </div>
          </div>
        ) : output ? (
          <div className="story-safe flex min-w-0 flex-1 flex-col">
            {basicDraft && (
              <p role="status" className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-ink-800">
                Our AI writer is unavailable right now, so this is a simpler draft built only from your note. Try again in a
                few minutes for the full draft.
              </p>
            )}
            <div className={`story-safe prose prose-sm min-w-0 max-w-full flex-1 overflow-y-auto whitespace-pre-wrap break-words font-display font-normal italic leading-relaxed text-ink-700 ${compact ? "max-h-[22rem]" : ""}`}>
              <HighlightedStory text={output} note={outputNote} />
            </div>
            <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-500">
              <Quote className="h-3.5 w-3.5 text-sage-600" />
              Highlighted: the child&apos;s words, exactly as the note has them.
            </p>
            <EvidencePanel evidence={evidence} onOpen={() => track("demo_evidence_opened", { example: outputNote === example.note })} />
            <div className="mt-4 border-t border-clay-200 pt-4 text-center">
              {ownDraft ? (
                <>
                  <p className="mb-2 text-xs text-ink-600">Keep this story. It goes straight into your free account, with 3 more every month. No card.</p>
                  <Link href="/signup?keep=1" onClick={keepThis} className="btn-primary px-4 py-2 text-xs" data-track={guide ? "guide_demo_keep" : "demo_keep"}>Keep this story</Link>
                </>
              ) : (
                <>
                  <p className="mb-2 text-xs text-ink-600">That was a real note and the draft StoryLoop wrote from it. Now try yours: no signup for your first try.</p>
                  <button
                    type="button"
                    onClick={() => { setInput(""); setTouched(true); setOutput(""); setError(""); document.getElementById(guide ? "guide-demo-note" : "demo-note")?.focus(); }}
                    className="btn-primary px-4 py-2 text-xs"
                    data-track="demo_try_mine"
                  >
                    Write mine
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          guide ? (
            <div className="flex min-w-0 flex-1 flex-col justify-center text-center">
              <Sparkles className="mx-auto h-6 w-6 text-clay-400" />
              <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-ink-600">
                Your draft appears here, with {framework === "NZ" ? "Te Whāriki" : framework === "AU" ? "EYLF V2.0" : framework === "UK" ? "EYFS" : framework === "IE" ? "Aistear" : "curriculum"} links that
                only claim what your note shows, usually in under a minute.
              </p>
              <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-ink-400">
                Tip: what the child did, one thing they said, and what happened next. Three lines is plenty.
              </p>
            </div>
          ) : (
            // The whole empty panel is the button (3 Nov 2026): visitors kept
            // clicking its text, expecting it to show them something.
            <button
              type="button"
              onClick={() => { track("demo_example_panel", {}); playExample(); }}
              className="group flex min-w-0 flex-1 flex-col items-center justify-center rounded-2xl px-2 py-4 text-center outline-none transition-colors hover:bg-cream-50/80 focus-visible:ring-2 focus-visible:ring-clay-300"
              data-track="demo_see_example"
            >
              <Sparkles className="h-6 w-6 text-clay-500" />
              <span className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-ink-600">
                Your draft appears here, with curriculum links that only claim what your note shows, usually in under a minute.
              </span>
              <span className="mt-4 inline-flex items-center gap-2 rounded-full bg-clay-700 px-5 py-2.5 text-sm font-bold text-paper shadow-soft group-hover:bg-clay-800">
                Watch one write itself from a real note
              </span>
              <span className="mt-2 text-xs text-ink-500">Takes a few seconds. No signup, nothing to type.</span>
            </button>
          )
        )}
      </div>
    </div>
  );
}
