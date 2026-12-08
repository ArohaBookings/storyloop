"use client";
import { type ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Sparkles,
  Loader2,
  Copy,
  Check,
  Mic,
  Camera,
  Square,
  RefreshCw,
  AlertCircle,
  X,
  ArrowRight,
  Pencil,
  Save,
  Download,
  ClipboardList,
  Wand2,
  Users,
  MessageCircleHeart,
  Heart,
  UserCheck,
  GraduationCap,
  LockKeyhole,
} from "lucide-react";
import ObservationCoach from "@/components/app/ObservationCoach";
import { track } from "@/lib/analytics/client";
import { shrinkPhoto } from "@/lib/photo-shrink";
import { hasUnclearMark } from "@/lib/notes-photo";
import StoryIntelligence from "@/components/app/StoryIntelligence";
import QuillAssistant from "@/components/app/QuillAssistant";
import ExportPackPanel from "@/components/app/ExportPackPanel";
import FamilyTranslationPanel from "@/components/app/FamilyTranslationPanel";
import LeaderCheck from "@/components/app/LeaderCheck";
import LeaderCard from "@/components/app/LeaderCard";
import { LEADER_ASK_START, leaderAnswerOnPage, leaderAskAnswered, leaderAskAtSave, leaderAskOnWrite, leaderCardDue, leaderCardMount, leaderCardSeenHere, leaderEligibilityAsk, leaderServerAnswer, markLeaderCardSeen, type LeaderAsk, type LeaderCardTrigger } from "@/lib/leader-card";
import { LEADER_PUSH_ON, WORDS_KEPT_ON } from "@/lib/build-switches";
import WordsKept from "@/components/app/WordsKept";
import FamilyShare from "@/components/app/FamilyShare";
import StoryReviewAsk from "@/components/app/StoryReviewAsk";
import AppLimitWall from "@/components/app/AppLimitWall";
import { useEducatorCheckoutLine } from "@/components/app/useEducatorCheckoutLine";
import PriceReminder from "@/components/app/PriceReminder";
import CheckoutReturn from "@/components/app/CheckoutReturn";
import NextStoryCard from "@/components/app/NextStoryCard";
import CopyPackButton from "@/components/app/CopyPackButton";
import { showCopyPackBeside } from "@/lib/copy-pack";
import { nextStoryCard, shouldOfferNextStory, type NextStoryChoice } from "@/lib/next-story";
import { trackEvent } from "@/lib/analytics/track-event";
import { claimPrompt, mayShowPrompt, reviewCopyCounts, type LeaderAnswer, type PromptSlot } from "@/lib/one-prompt";
import { keepWallWork, takeWallWork } from "@/lib/app-wall";
import { readKeptStory, takeKeptNote } from "@/lib/keep-story";
import { looksNonLatin } from "@/lib/note-language";
import { ROOM_HANDOFF_STORY } from "@/lib/room-mode";
import type { ChildProfile } from "@/lib/children";
import { hasFeatureAccess, normalizePlanKey, type PlanKey } from "@/lib/plans";
import {
  normalizeDepth,
  normalizePedagogyFocus,
  normalizeTeReoLevel,
  normalizeTone,
  type PedagogyFocus,
  type StoryDepth,
  type StoryTone,
  type TeReoLevel,
} from "@/lib/story-options";
import { FRAMEWORK_LABELS, normalizeAnyFramework, type AnyFrameworkId } from "@/lib/international-frameworks";
import type { PrivacyGuardianResult } from "@/lib/privacy-guardian";
import { MIN_STORY_OBSERVATION_CHARACTERS } from "@/lib/story-clarification";
import { CARRY_FROM_STATEMENT, CARRY_PARAM, takeCarriedStatement } from "@/lib/statement-to-story";

const PLACEHOLDERS = [
  "Example only - replace this with your real notes:\nRuby (2yo) built a block tower. It fell twice, then she tried again with a wider base and clapped when it stayed up.",
  "Example only - replace this with your real notes:\nDuring group story time, Jax pointed to the pictures, asked \"what's that?\" several times, and began predicting what might happen next.",
  "Example only - replace this with your real notes:\nMaya and Sam played shopkeepers outside. Maya used pretend money, took turns as cashier, and said, \"That will be five dollars please.\"",
];

const SAMPLE_OBSERVATION =
  "Today Lily spent time building a tower with wooden blocks. It fell twice, and she paused each time before trying again. She asked another child to hold the base steady, then smiled and said, \"It stayed!\" when the tower stood up.";

// Shown while the story is being written. The frontier writer takes a little
// longer than a quick autocomplete — these steps reassure the educator that
// real, careful work is happening rather than leaving them on a bare spinner.
const GENERATION_STEPS = [
  "Reading your observation closely…",
  "Noticing the learning that matters most…",
  "Matching it to the right curriculum links…",
  "Writing it in a polished educator voice…",
  "Adding practical, in-the-room next steps…",
];

const TONE_OPTIONS = [
  ["natural", "Natural educator"],
  ["warm", "Warm reflective"],
  ["professional", "Professional"],
  ["simple", "Simple"],
] as const satisfies ReadonlyArray<readonly [StoryTone, string]>;

const PEDAGOGY_OPTIONS = [
  ["balanced", "Balanced story"],
  ["intentional_teaching", "Intentional teaching response"],
  ["child_voice", "Child voice and agency"],
  ["family_partnership", "Family partnership"],
  ["working_theories", "Working theories and inquiry"],
] as const satisfies ReadonlyArray<readonly [PedagogyFocus, string]>;

const STYLE_OPEN_KEY = "storyloop-generate-style-open";

type InputMethod = "typed" | "paste" | "voice" | "photo" | "sample" | "backlog";

type BacklogItem = {
  id: string;
  observation: string;
  recommendation: "full_story" | "short_update" | "combine" | "skip";
  priority: "high" | "medium" | "low";
  reason: string;
  suggestedTitle: string;
  storySeed: string;
  frameworkHint: string;
};

type BacklogResult = {
  summary: string;
  items: BacklogItem[];
  nextBestAction: string;
  upgradeNudge?: boolean;
};

type FamilyPack = {
  familyMessage: string;
  familyQuestion: string;
  homeConnection: string;
  photoCaption: string;
  handoverNote: string;
  teacherCheck: string;
};

const UPGRADE_PROMPT_STORAGE_KEY = `storyloop-upgrade-prompt-${new Date().getFullYear()}-${new Date().getMonth() + 1}`;

export default function GeneratePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [observations, setObservations] = useState("");
  // Mirrors `observations` so the first-run prefill can check emptiness without
  // depending on the state at the time the account fetch resolves.
  const observationsRef = useRef("");
  useEffect(() => {
    observationsRef.current = observations;
  }, [observations]);
  const [inputMethod, setInputMethod] = useState<InputMethod>("typed");
  const [showFirstStoryWizard, setShowFirstStoryWizard] = useState(false);
  const [showCentreVoice, setShowCentreVoice] = useState(false);
  // Style and extras stay tucked away unless someone opened them last time.
  const [showStyleOptions, setShowStyleOptions] = useState(false);
  const [accountPlan, setAccountPlan] = useState<PlanKey>("free");
  const [centrePhilosophy, setCentrePhilosophy] = useState("");
  const [likedPhrases, setLikedPhrases] = useState("");
  const [avoidedPhrases, setAvoidedPhrases] = useState("");
  const [mode, setMode] = useState<"story" | "backlog">("story");
  const [backlogLoading, setBacklogLoading] = useState(false);
  const [backlogResult, setBacklogResult] = useState<BacklogResult | null>(null);
  const [showBacklogUpgradeNudge, setShowBacklogUpgradeNudge] = useState(false);
  const [children, setChildren] = useState<ChildProfile[]>([]);
  const [selectedChildId, setSelectedChildId] = useState("");
  const [childName, setChildName] = useState("");
  // A story kept from the demo, arriving with this visit (read before KeepStoryImporter files it away).
  const keptStoryAtLoad = useRef(false);
  // Arriving from a statement draft (B8, 25 Nov 2026): the note is read once, on the first load.
  const statementCarryTaken = useRef(false);
  useEffect(() => {
    keptStoryAtLoad.current = Boolean(readKeptStory({ includeUnconfirmed: true }));
  }, []);
  const [educatorNames, setEducatorNames] = useState("");
  const [ageGroup, setAgeGroup] = useState("");
  const [tone, setTone] = useState<StoryTone>("natural");
  // "To the child" (3 Nov 2026): off unless the educator chooses it, for this story only.
  const [speakToChild, setSpeakToChild] = useState(false);
  const [depth, setDepth] = useState<StoryDepth>("balanced");
  const [location, setLocation] = useState<AnyFrameworkId>("AU");
  const [includeTeReoLevel, setIncludeTeReoLevel] = useState<TeReoLevel>("low");
  const [includeKowhitiWhakapae, setIncludeKowhitiWhakapae] = useState(false);
  const [includeTapasa, setIncludeTapasa] = useState(false);
  const [pedagogyFocus, setPedagogyFocus] = useState<PedagogyFocus>("balanced");
  const [savingPreferences, setSavingPreferences] = useState(false);
  const [preferencesMessage, setPreferencesMessage] = useState("");
  const [story, setStory] = useState("");
  const [storyTitle, setStoryTitle] = useState("");
  const [storyId, setStoryId] = useState("");
  // F5 (3 Dec 2026, LEADER_PUSH_ON; repaired 9 Dec): the saved story, from her
  // third on, that may bring the quiet leader card with no copy, and why
  // (lib/leader-card.ts leaderCardDue). Once the server has answered for any
  // story on this page, no later save asks again: it offers the card once ever.
  const [leaderDue, setLeaderDue] = useState<{ id: string; trigger: LeaderCardTrigger }>({ id: "", trigger: "third_story" });
  const leaderAnswered = useRef(false);
  const savedThisPage = useRef(new Set<string>());
  // RR-1 (9 Dec 2026, second pass): the server's answer to "could she have the card?", asked while a
  // story is being written, so the card arrives in the same paint as the story (lib/leader-card.ts).
  // R2 (third pass): tagged with the writing it was asked for; leaderWriting counts the stories started here.
  const leaderEligible = useRef<LeaderAsk>(LEADER_ASK_START);
  const leaderWriting = useRef(0);
  // R7 (fourth pass): copy-card checks still on their way, counted even after the card has left the page.
  const leaderCopyChecks = useRef(0);
  // F6 (WORDS_KEPT_ON): the note a story was written from, kept with its id, so
  // "Your words kept" compares with what was sent, not a note edited since.
  const [storyNote, setStoryNote] = useState<{ id: string; note: string }>({ id: "", note: "" });
  const [storyDraft, setStoryDraft] = useState("");
  const [editingStory, setEditingStory] = useState(false);
  const [savingStory, setSavingStory] = useState(false);
  const [storySaveMessage, setStorySaveMessage] = useState("");
  // The AI could not write this one; the basic writer did (see /api/generate).
  const [basicDraft, setBasicDraft] = useState(false);
  const [outcomes, setOutcomes] = useState<string[]>([]);
  const [curriculumLinks, setCurriculumLinks] = useState<string[]>([]);
  const [nextSteps, setNextSteps] = useState<string[]>([]);
  const [learningSummary, setLearningSummary] = useState("");
  const [childVoice, setChildVoice] = useState("");
  const [learningDispositions, setLearningDispositions] = useState<string[]>([]);
  const [socialEmotionalLinks, setSocialEmotionalLinks] = useState<string[]>([]);
  const [culturalConnections, setCulturalConnections] = useState<string[]>([]);
  const [assumptions, setAssumptions] = useState<string[]>([]);
  const [whanauConnection, setWhanauConnection] = useState("");
  const [evidenceAnchors, setEvidenceAnchors] = useState<string[]>([]);
  const [educatorChecks, setEducatorChecks] = useState<string[]>([]);
  const [pedagogyLinks, setPedagogyLinks] = useState<string[]>([]);
  const [frameworkEvidence, setFrameworkEvidence] = useState<string[]>([]);
  const [storyQuality, setStoryQuality] = useState<{
    score?: number;
    passes?: boolean;
    revisionCount?: number;
    issues?: string[];
    strengths?: string[];
  } | null>(null);
  const [privacyGuardian, setPrivacyGuardian] = useState<PrivacyGuardianResult | null>(null);
  const [parentFriendlyVersion, setParentFriendlyVersion] = useState("");
  const [parentVersionLoading, setParentVersionLoading] = useState(false);
  const [familyPack, setFamilyPack] = useState<FamilyPack | null>(null);
  const [familyPackLoading, setFamilyPackLoading] = useState(false);
  const [familyQuestion, setFamilyQuestion] = useState("");
  const [followUpPrompt, setFollowUpPrompt] = useState("");
  const [sourceStoryId, setSourceStoryId] = useState("");
  const [sourceCaptureId, setSourceCaptureId] = useState("");
  const [remaining, setRemaining] = useState<string | number>("");
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  // "Photo of my notes": the words on paper, read into the box (lib/ai/read-notes.ts).
  const [readingPhoto, setReadingPhoto] = useState(false);
  const [error, setError] = useState("");
  const [clarification, setClarification] = useState<{
    kind?: string;
    reason: string;
    questions: string[];
  } | null>(null);
  const [clarificationAnswers, setClarificationAnswers] = useState<string[]>([]);
  const [clarificationStep, setClarificationStep] = useState(0);
  const [transcriptionMessage, setTranscriptionMessage] = useState("");
  const [upgradeRequired, setUpgradeRequired] = useState(false);
  const [billingRequired, setBillingRequired] = useState(false);
  const [copied, setCopied] = useState(false);
  const [recording, setRecording] = useState(false);
  const [showUpgradePrompt, setShowUpgradePrompt] = useState(false);
  const [upgradePromptKind, setUpgradePromptKind] = useState<"first_story" | "one_left">("one_left");
  // "1 free story left": the money checkout will really charge her (lib/wall-offer.ts).
  const { line: oneLeftPriceLine } = useEducatorCheckoutLine(showUpgradePrompt && upgradePromptKind === "one_left");
  // The free-limit wall (lib/app-wall.ts): in the page, under her work, never a pop-up.
  const [showLimitModal, setShowLimitModal] = useState(false);
  // Back from a wall's checkout: "upgraded" or "cancelled", read once from the address.
  const [checkoutReturn, setCheckoutReturn] = useState<{ status: "upgraded" | "cancelled"; plan: string | null; sessionId: string | null } | null>(null);
  // For the first-session events: what the account looked like when the page loaded.
  const [accountAtLoad, setAccountAtLoad] = useState<{ id: string; totalStories: number; signedUpAt: number | null } | null>(null);
  // R9 (fourth pass): a leader card already painted for this account in this browser (lib/leader-card.ts), read once
  // per account. While it is set the page asks nothing about the card. Switch off: nothing is read.
  const leaderSeenHere = useMemo(() => leaderCardSeenHere(accountAtLoad?.id), [accountAtLoad?.id]);
  // RR-1: while a story is being written, ask once whether she could have the leader card ("eligible"
  // records nothing; lib/leader-card.ts leaderEligibilityAsk). The story is never held for it: at the
  // save the card comes only with a yes already in hand, else it waits for her next save. A request
  // that fails, or any answer that is not a rule "no" (R3), goes back to "not asked", so a later save may ask again.
  // R2 (third pass): each story started on this page is one writing. Its own effect, on loading only,
  // so the account arriving mid-writing does not count a second one.
  useEffect(() => {
    if (loading) leaderWriting.current += 1;
  }, [loading]);
  useEffect(() => {
    if (!loading || !LEADER_PUSH_ON) return;
    const writing = leaderWriting.current;
    const trigger = leaderEligibilityAsk({ totalAtLoad: accountAtLoad?.totalStories ?? null, savedThisPage: savedThisPage.current.size, answered: leaderAnswered.current || leaderSeenHere, copyChecking: leaderCopyChecks.current > 0, eligibility: leaderEligible.current.state });
    const { next, ask } = leaderAskOnWrite(leaderEligible.current, writing, trigger);
    leaderEligible.current = next;
    if (!ask) return;
    fetch("/api/leader-card", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "eligible", trigger: ask }) })
      .then(async (response) => leaderServerAnswer(response.ok, await response.json().catch(() => null)))
      .catch(() => "error" as const)
      .then((answer) => {
        // R3: "no" only when one of the card's rules said no; any error goes back to "not asked".
        // D: kept only for the writing it was asked for, and only until that story is saved.
        leaderEligible.current = leaderAskAnswered(leaderEligible.current, writing, answer);
      });
  }, [loading, accountAtLoad, leaderSeenHere]);
  const [placeholder, setPlaceholder] = useState(PLACEHOLDERS[0]);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const storyPanelRef = useRef<HTMLDivElement | null>(null);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [liveRecordingSupported, setLiveRecordingSupported] = useState(false);
  const [suggestUploadFallback, setSuggestUploadFallback] = useState(false);

  // Room mode (lib/room-mode.ts) hands over a checked transcript for one child.
  useEffect(() => {
    if (searchParams.get("room") !== "1") return;
    try {
      const words = window.sessionStorage.getItem(ROOM_HANDOFF_STORY);
      if (!words) return;
      window.sessionStorage.removeItem(ROOM_HANDOFF_STORY);
      setObservations(words);
      setInputMethod("voice");
    } catch {
      /* nothing to hand over */
    }
  }, [searchParams]);

  useEffect(() => {
    setPlaceholder(PLACEHOLDERS[Math.floor(Math.random() * PLACEHOLDERS.length)]);
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz?.includes("Auckland")) setLocation("NZ");
    if (tz?.startsWith("Australia/")) setLocation("AU");
    if (tz === "Europe/London") setLocation("UK");
    if (tz === "Europe/Dublin") setLocation("IE");
    if (typeof window !== "undefined") {
      const touchDevice =
        /Android|iPhone|iPad|iPod/i.test(window.navigator.userAgent) ||
        window.navigator.maxTouchPoints > 1 ||
        window.matchMedia?.("(pointer: coarse)").matches;
      setIsTouchDevice(touchDevice);
      setLiveRecordingSupported(canUseLiveRecording());
    }

    void Promise.all([
      fetch("/api/me").then((response) => response.ok ? response.json() : null),
      fetch("/api/children").then((response) => response.ok ? response.json() : null),
    ])
      .then(([accountData, childData]) => {
        const preferences = accountData?.profile?.story_preferences;
        setAccountPlan(normalizePlanKey(accountData?.profile?.plan));
        if (preferences?.defaultFramework) {
          setLocation(normalizeAnyFramework(preferences.defaultFramework));
        }
        if (preferences?.preferredTone) {
          setTone(normalizeTone(preferences.preferredTone));
        }
        if (preferences?.depthPreference) {
          setDepth(normalizeDepth(preferences.depthPreference));
        }
        if (preferences?.includeTeReoLevel) {
          setIncludeTeReoLevel(normalizeTeReoLevel(preferences.includeTeReoLevel));
        }
        if (typeof preferences?.includeKowhitiWhakapae === "boolean") {
          setIncludeKowhitiWhakapae(preferences.includeKowhitiWhakapae);
        }
        if (typeof preferences?.includeTapasa === "boolean") {
          setIncludeTapasa(preferences.includeTapasa);
        }
        if (preferences?.pedagogyFocus) {
          setPedagogyFocus(normalizePedagogyFocus(preferences.pedagogyFocus));
        }
        if (typeof preferences?.centrePhilosophy === "string") {
          setCentrePhilosophy(preferences.centrePhilosophy);
          setShowCentreVoice(Boolean(preferences.centrePhilosophy));
        }
        if (Array.isArray(preferences?.likedPhrases)) {
          setLikedPhrases(preferences.likedPhrases.join(", "));
        }
        if (Array.isArray(preferences?.avoidedPhrases)) {
          setAvoidedPhrases(preferences.avoidedPhrases.join(", "));
        }
        // Require a profile we actually loaded. If /api/me failed, accountData
        // is null and total_stories would read as 0 through the nullish
        // default, which would drop a sample observation onto the page of an
        // educator with hundreds of stories.
        const loadedProfile = accountData?.profile;
        // The counter alone is not trusted with a zero (fault P11: a few early
        // accounts have stories and a counter of 0): /api/me checks the stories
        // table, and an account it says has stories is never treated as new.
        const noStoryYet = Boolean(loadedProfile) && (loadedProfile.total_stories ?? 0) === 0 && accountData?.hasStories !== true;
        if (loadedProfile && typeof loadedProfile.id === "string") {
          const signedUp = typeof accountData?.signedUpAt === "string" ? Date.parse(accountData.signedUpAt) : NaN;
          setAccountAtLoad((previous) => previous ?? {
            id: loadedProfile.id,
            totalStories: noStoryYet ? 0 : Math.max(1, loadedProfile.total_stories ?? 0),
            signedUpAt: Number.isFinite(signedUp) ? signedUp : null,
          });
        }
        // From a statement draft (B8, lib/statement-to-story.ts): the same note in the box, and the first name, never over her own typing.
        let carried: { note: string; name: string } | null = null;
        if (!statementCarryTaken.current && searchParams.get(CARRY_PARAM) === CARRY_FROM_STATEMENT && typeof window !== "undefined") {
          statementCarryTaken.current = true;
          carried = takeCarriedStatement();
          if (carried && !observationsRef.current.trim()) {
            setObservations(carried.note);
            setInputMethod("typed");
            if (carried.name && !searchParams.get("child")) setChildName(carried.name);
          } else {
            carried = null;
          }
        }
        if (loadedProfile && noStoryYet && typeof window !== "undefined") {
          // Arriving straight from signup (?welcome=1) always gets the guided
          // first-story wizard, even if it was dismissed in a past session.
          const justSignedUp = searchParams.get("welcome") === "1";
          // Not over a story she kept from before signing up (review 2, R2-10): she has just
          // written one, and its "saved" note is the one prompt on the screen.
          setShowFirstStoryWizard(!keptStoryAtLoad.current && !carried && (justSignedUp || window.sessionStorage.getItem("storyloop-first-story-wizard") !== "dismissed"));

          // Put the sample IN the box rather than behind a button. 61% of
          // signups never write a first story, and the landing page showed the
          // same thing: asking someone to click before they have seen anything
          // loses most of them, while the identical content sitting there
          // already does not. Only ever for an account with zero stories, and
          // never over text the educator has started typing.
          // Her own note from the demo's limit (B5, 25 Nov 2026) goes in the box instead of the sample.
          const keptNote = justSignedUp && !carried ? takeKeptNote() : null;
          if (carried) {
            // Her statement note is already in the box: no sample over it.
          } else if (keptNote && !observationsRef.current.trim()) {
            setObservations(keptNote);
            setInputMethod("typed");
          } else if (!observationsRef.current.trim()) {
            setObservations(SAMPLE_OBSERVATION);
            setInputMethod("sample");
          }
        }
        const loadedChildren = Array.isArray(childData?.children) ? childData.children : [];
        setChildren(loadedChildren);
        const requestedChild = searchParams.get("child");
        const selected = loadedChildren.find((child: ChildProfile) => child.id === requestedChild);
        if (selected) {
          setSelectedChildId(selected.id);
          setChildName(selected.name);
          setAgeGroup(selected.age_group ?? "");
        }
      })
      .catch(() => {});
  }, [searchParams]);

  useEffect(() => {
    const fromStory = searchParams.get("from");
    if (!fromStory || fromStory === sourceStoryId) return;

    void fetch(`/api/stories/${encodeURIComponent(fromStory)}`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Could not load the earlier story.");
        return data.story;
      })
      .then((source) => {
        const metadata =
          source?.metadata && typeof source.metadata === "object"
            ? (source.metadata as Record<string, unknown>)
            : {};
        const prompt =
          typeof metadata.followUpPrompt === "string" && metadata.followUpPrompt.trim()
            ? metadata.followUpPrompt.trim()
            : "What happened when this learning was revisited?";
        const nextSteps = Array.isArray(source?.next_steps)
          ? source.next_steps.filter((item: unknown): item is string => typeof item === "string").slice(0, 2)
          : [];

        setChildName(source?.child_name ?? "");
        setAgeGroup(source?.age_group ?? "");
        setSelectedChildId(source?.child_id ?? "");
        setObservations(
          [
            `Follow-up to the earlier story for ${source?.child_name || "this child"}.`,
            `Notice next: ${prompt}`,
            nextSteps.length ? `Earlier response ideas: ${nextSteps.join(" / ")}` : "",
            "",
            "What happened this time:",
          ]
            .filter(Boolean)
            .join("\n")
        );
        setSourceStoryId(fromStory);
      })
      .catch((followUpError) => {
        setError(followUpError instanceof Error ? followUpError.message : "Could not load the earlier story.");
      });
  }, [searchParams, sourceStoryId]);

  useEffect(() => {
    const captureId = searchParams.get("capture");
    if (!captureId || captureId === sourceCaptureId) return;

    void fetch(`/api/daily-captures/${encodeURIComponent(captureId)}`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Could not load the captured moment.");
        return data.capture;
      })
      .then((capture) => {
        setObservations(capture.note ?? "");
        setSelectedChildId(capture.child_id ?? "");
        setChildName(capture.child_name ?? "");
        setInputMethod("typed");
        setSourceCaptureId(captureId);
      })
      .catch((captureError) => {
        setError(captureError instanceof Error ? captureError.message : "Could not load the captured moment.");
      });
  }, [searchParams, sourceCaptureId]);

  useEffect(() => {
    return () => {
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    if (!loading) {
      setLoadingStep(0);
      return;
    }
    const interval = setInterval(() => {
      setLoadingStep((step) => (step + 1) % GENERATION_STEPS.length);
    }, 3200);
    return () => clearInterval(interval);
  }, [loading]);

  useEffect(() => {
    if (location !== "NZ") {
      setIncludeTeReoLevel("low");
      setIncludeKowhitiWhakapae(false);
    }
  }, [location]);

  const chooseFramework = (framework: AnyFrameworkId) => {
    setLocation(framework);
    if (framework !== "NZ") {
      setIncludeTeReoLevel("low");
      setIncludeKowhitiWhakapae(false);
    }
  };

  const resetOutput = () => {
    setStory("");
    setStoryTitle("");
    setStoryId("");
    setStoryDraft("");
    setEditingStory(false);
    setSavingStory(false);
    setStorySaveMessage("");
    setOutcomes([]);
    setCurriculumLinks([]);
    setNextSteps([]);
    setLearningSummary("");
    setChildVoice("");
    setLearningDispositions([]);
    setSocialEmotionalLinks([]);
    setCulturalConnections([]);
    setAssumptions([]);
    setWhanauConnection("");
    setEvidenceAnchors([]);
    setEducatorChecks([]);
    setPedagogyLinks([]);
    setFrameworkEvidence([]);
    setStoryQuality(null);
    setPrivacyGuardian(null);
    setParentFriendlyVersion("");
    setParentVersionLoading(false);
    setFamilyPack(null);
    setFamilyPackLoading(false);
    setFamilyQuestion("");
    setFollowUpPrompt("");
  };

  // The story on screen when Generate is pressed. A free-limit refusal puts it
  // back, so her finished work stays on screen above the wall (18 Nov 2026: it
  // used to be wiped before the refusal arrived, leaving an empty panel).
  const snapshotOutput = () => ({
    story, storyTitle, storyId, storyDraft, basicDraft, outcomes, curriculumLinks, nextSteps, learningSummary, childVoice,
    learningDispositions, socialEmotionalLinks, culturalConnections, assumptions, whanauConnection, evidenceAnchors,
    educatorChecks, pedagogyLinks, frameworkEvidence, storyQuality, privacyGuardian, parentFriendlyVersion, familyPack,
    familyQuestion, followUpPrompt,
  });
  const restoreOutput = (o: ReturnType<typeof snapshotOutput>) => {
    setStory(o.story); setStoryTitle(o.storyTitle); setStoryId(o.storyId); setStoryDraft(o.storyDraft); setBasicDraft(o.basicDraft);
    setOutcomes(o.outcomes); setCurriculumLinks(o.curriculumLinks); setNextSteps(o.nextSteps); setLearningSummary(o.learningSummary);
    setChildVoice(o.childVoice); setLearningDispositions(o.learningDispositions); setSocialEmotionalLinks(o.socialEmotionalLinks);
    setCulturalConnections(o.culturalConnections); setAssumptions(o.assumptions); setWhanauConnection(o.whanauConnection);
    setEvidenceAnchors(o.evidenceAnchors); setEducatorChecks(o.educatorChecks); setPedagogyLinks(o.pedagogyLinks);
    setFrameworkEvidence(o.frameworkEvidence); setStoryQuality(o.storyQuality); setPrivacyGuardian(o.privacyGuardian);
    setParentFriendlyVersion(o.parentFriendlyVersion); setFamilyPack(o.familyPack); setFamilyQuestion(o.familyQuestion);
    setFollowUpPrompt(o.followUpPrompt);
  };

  const resetClarification = () => {
    setClarification(null);
    setClarificationAnswers([]);
    setClarificationStep(0);
  };

  const updateClarificationAnswer = (index: number, value: string) => {
    setClarificationAnswers((previous) => {
      const next = [...previous];
      next[index] = value;
      return next;
    });
  };

  const normalizeClarificationAnswers = (answers: string[]) =>
    answers
      .map((answer) => answer.trim())
      .filter(Boolean)
      .slice(0, 3);

  const parseEducatorNames = (value: string) =>
    Array.from(
      new Set(
        value
          .split(",")
          .map((item) => item.trim().replace(/\s+/g, " "))
          .filter((item) => item.length > 1)
          .slice(0, 4)
      )
    );

  // First-session steps (18 Nov 2026): 11 of 29 new accounts opened the app and
  // never wrote a story, and nothing recorded where they stopped. A flag when
  // the first note is started and the id of the first story: never any text.
  const firstStoryLogged = useRef(false);
  const noteFirstStory = (newStoryId: string) => {
    if (firstStoryLogged.current || !accountAtLoad || accountAtLoad.totalStories !== 0) return;
    firstStoryLogged.current = true;
    trackEvent("app_first_story_done", {
      story_id: newStoryId || null,
      seconds_since_signup: accountAtLoad.signedUpAt ? Math.round((Date.now() - accountAtLoad.signedUpAt) / 1000) : null,
    });
  };
  // The next story (lib/next-story.ts, proposal C). How many different notes
  // became stories on this page (Regenerate keeps the same note, so the same
  // story), whether the first was the example, and the card's state.
  const lastStoryNote = useRef<string | null>(null);
  const notesSoFar = useRef(0);
  const firstNoteWasExample = useRef(false);
  // "gone": a second note became a story without the card, so the first is behind her.
  const [nextStory, setNextStory] = useState<"none" | "offered" | "started" | "gone">("none");
  const noteStoryNote = (note: string, method: InputMethod) => {
    if (lastStoryNote.current === note) return;
    lastStoryNote.current = note;
    notesSoFar.current += 1;
    // The example only while the box still holds it word for word: typing over
    // the example leaves the input method at "sample", but the note is hers.
    if (notesSoFar.current === 1) firstNoteWasExample.current = method === "sample" && note === SAMPLE_OBSERVATION.trim();
    else setNextStory((state) => (state === "started" ? state : "gone"));
  };
  /** She copied, exported or saved the story on screen: under her first story, offer the next one. */
  const offerNextStory = () => {
    if (nextStory !== "none") return;
    const offer = shouldOfferNextStory({
      newAccount: accountAtLoad !== null && accountAtLoad.totalStories === 0,
      notesSoFar: notesSoFar.current,
      hasStory: Boolean(story),
      takenAway: true,
      started: false,
      walled: showLimitModal || Boolean(clarification),
    });
    if (!offer) return;
    setNextStory("offered");
    trackEvent("second_story_offered", { story_id: storyId || null });
  };
  // Story 1 to story 3 (26 Nov 2026): the card used to wait for Copy, Export or Save, and new
  // writers mostly read their first story and left (offered once since 20 Nov; of 12 Australian
  // writers with one or two stories, none came back another day). It now comes as soon as her
  // first story is on screen, so the next one is one tap away while she is still here. The rest
  // of the rule is unchanged (new account, first note, no wall or questions showing).
  useEffect(() => {
    if (!story || !storyId) return;
    offerNextStory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story, storyId]);
  const startNextStory = (choice: NextStoryChoice) => {
    trackEvent("second_story_started", { story_id: storyId || null, child: choice });
    setNextStory("started");
    setMode("story");
    resetClarification();
    setError("");
    setObservations("");
    setInputMethod("typed");
    if (choice === "another") {
      setSelectedChildId("");
      setChildName("");
      setAgeGroup("");
    }
    // Focus inside the tap so a phone opens its keyboard, then bring the box into view.
    const box = document.getElementById("gen-observations") as HTMLTextAreaElement | null;
    box?.focus({ preventScroll: true });
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    window.requestAnimationFrame(() => box?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" }));
  };

  const firstNoteLogged = useRef(false);
  useEffect(() => {
    if (firstNoteLogged.current || !accountAtLoad || accountAtLoad.totalStories !== 0) return;
    const note = observations.trim();
    // The example put in the box for a new account is not her note.
    if (!note || note === SAMPLE_OBSERVATION.trim()) return;
    firstNoteLogged.current = true;
    const key = `storyloop_first_note_${accountAtLoad.id}`;
    try {
      if (window.localStorage.getItem(key)) return;
      window.localStorage.setItem(key, "1");
    } catch {
      /* storage blocked: sent once for this page load */
    }
    const method = inputMethod === "voice" ? "voice" : inputMethod === "photo" ? "photo" : inputMethod === "sample" ? "example" : "typed";
    trackEvent("app_first_note_started", { method });
  }, [observations, inputMethod, accountAtLoad]);

  // Back from a wall's checkout (lib/app-wall.ts): her note and her story are put back.
  useEffect(() => {
    const upgraded = searchParams.get("upgraded") === "true";
    const cancelled = searchParams.get("checkout") === "cancelled";
    if (!upgraded && !cancelled) return;
    setCheckoutReturn({ status: upgraded ? "upgraded" : "cancelled", plan: searchParams.get("plan"), sessionId: searchParams.get("session_id") });
    const work = takeWallWork("/generate");
    if (work?.note) {
      setObservations(work.note);
      setInputMethod("typed");
    }
    if (work?.storyId) {
      const keptId = work.storyId;
      void fetch(`/api/stories/${encodeURIComponent(keptId)}`)
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => {
          const saved = data?.story;
          if (!saved || typeof saved.story_text !== "string") return;
          setStory(saved.story_text);
          setStoryDraft(saved.story_text);
          setStoryId(keptId);
          // Shown again for her to see, never carried into the next story (review 2, R2-00): the
          // note in the box may be about another child, so the child's name, profile and age stay
          // exactly as she leaves them for THIS note (empty unless she types or picks one).
          if (Array.isArray(saved.next_steps)) setNextSteps(saved.next_steps.filter((item: unknown): item is string => typeof item === "string"));
        })
        .catch(() => {});
    }
    // A reload must not count the return twice.
    window.history.replaceState(null, "", "/generate");
  }, [searchParams]);

  const keepWorkForCheckout = () => {
    keepWallWork({ page: "/generate", note: observations, storyId: storyId || null, draft: null, framework: null, mode: null });
  };

  const handleGenerate = async (
    clarificationAnswersOverride: string[] = [],
    proceedWithoutClarification = false
  ) => {
    if (observations.trim().length < MIN_STORY_OBSERVATION_CHARACTERS) {
      setError("Please add at least a very short observation");
      return;
    }
    // A word the photo reader could not read is never guessed, and never
    // reaches a story: the educator fills it in or removes it first.
    if (hasUnclearMark(observations)) {
      setError("A word from your photo is still marked [unclear]. Replace it with what you wrote, or delete it, then generate.");
      return;
    }

    const submittedClarificationAnswers = normalizeClarificationAnswers(clarificationAnswersOverride);

    // The story page used to record nothing (found 10 Nov 2026): of the last 22
    // signups, 8 never wrote a story and nobody could say whether they pressed
    // Generate. These four events are counts only; no note or story text is sent.
    const startedAt = Date.now();
    const noteWords = observations.trim().split(/\s+/).length;
    track("app_generate_click", { inputMethod, noteWords, mode: "story", hasStory: Boolean(story) });
    // On a phone the story panel sits below the form. Bring it to the top of the
    // screen as it starts writing, so the story arrives where they are looking.
    if (typeof window !== "undefined" && window.innerWidth < 1280) {
      window.setTimeout(() => storyPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
    }

    setLoading(true);
    setError("");
    resetClarification();
    const onScreen = snapshotOutput();
    resetOutput();
    setUpgradeRequired(false);
    setBillingRequired(false);
    setShowLimitModal(false);
    setShowUpgradePrompt(false);

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          observations,
          childId: selectedChildId || undefined,
          childName: childName || undefined,
          ageGroup: ageGroup || undefined,
          tone,
          depth,
          location,
          includeTeReoLevel: location === "NZ" ? includeTeReoLevel : "low",
          includeKowhitiWhakapae: location === "NZ" ? includeKowhitiWhakapae : false,
          includeTapasa,
          pedagogyFocus,
          sourceStoryId: sourceStoryId || undefined,
          inputMethod,
          educatorNames: parseEducatorNames(educatorNames),
          clarificationAnswers: submittedClarificationAnswers,
          proceedWithoutClarification,
          ...(speakToChild && (location === "NZ" || location === "AU") ? { speakToChild: true } : {}),
        }),
      });
      const data = await res.json();
      if (data.needsClarification) {
        const questions = Array.isArray(data.clarificationQuestions)
          ? data.clarificationQuestions.filter((question: unknown): question is string => typeof question === "string" && question.trim().length > 0).slice(0, 3)
          : [];

        setClarification({
          kind: data.clarificationKind,
          reason: data.clarificationReason ?? "A little more context is needed before this becomes a learning story.",
          questions,
        });
        setClarificationAnswers(questions.map(() => ""));
        setClarificationStep(0);
        setRemaining(data.remaining ?? "");
        setAccountPlan(normalizePlanKey(data.plan));
        track("app_clarification", { inputMethod, noteWords, questions: questions.length });
        setTimeout(() => storyPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
        return;
      }
      if (!res.ok) {
        track("app_story_error", { status: res.status, limit: Boolean(data.upgradeRequired), billing: Boolean(data.billingRequired) });
        setError(data.error ?? "Failed");
        if (data.billingRequired) {
          setBillingRequired(true);
        }
        if (data.upgradeRequired) {
          restoreOutput(onScreen);
          setUpgradeRequired(true);
          setShowLimitModal(true);
        }
        return;
      }

      track("app_story_shown", { inputMethod, noteWords, storyWords: String(data.story ?? "").trim().split(/\s+/).length, seconds: Math.round((Date.now() - startedAt) / 1000), basicDraft: data.basicDraft === true });
      setStory(data.story);
      setBasicDraft(data.basicDraft === true);
      setStoryTitle(data.storyTitle ?? "");
      setStoryDraft(data.story);
      setStoryId(typeof data.storyId === "string" ? data.storyId : "");
      if (typeof data.storyId === "string" && data.storyId) setStoryNote({ id: data.storyId, note: observations });
      const newlySaved = typeof data.storyId === "string" && data.storyId && accountAtLoad && !savedThisPage.current.has(data.storyId) ? data.storyId : "";
      if (newlySaved) savedThisPage.current.add(newlySaved);
      setOutcomes(data.outcomes ?? []);
      setCurriculumLinks(data.curriculumLinks ?? []);
      setNextSteps(data.nextSteps ?? []);
      setLearningSummary(data.learningSummary ?? "");
      setChildVoice(data.childVoice ?? "");
      setLearningDispositions(data.learningDispositions ?? []);
      setSocialEmotionalLinks(data.socialEmotionalLinks ?? []);
      setCulturalConnections(data.culturalConnections ?? []);
      setAssumptions(data.assumptions ?? []);
      setWhanauConnection(data.whanauConnection ?? "");
      setEvidenceAnchors(data.evidenceAnchors ?? []);
      setEducatorChecks(data.educatorChecks ?? []);
      setPedagogyLinks(data.pedagogyLinks ?? []);
      setFrameworkEvidence(data.frameworkEvidence ?? []);
      setStoryQuality(data.storyQuality ?? null);
      setPrivacyGuardian(data.privacyGuardian ?? null);
      setFamilyQuestion(data.familyQuestion ?? "");
      setFollowUpPrompt(data.followUpPrompt ?? "");
      setAccountPlan(normalizePlanKey(data.plan));
      setRemaining(data.remaining);
      noteFirstStory(typeof data.storyId === "string" ? data.storyId : "");
      noteStoryNote(observations.trim(), inputMethod);
      // The page moves while a story is written (cards close, the panel grows), so
      // on a phone or tablet the finished story is brought to the top of the screen
      // once more when it arrives. Without this it sat two screens below the button.
      if (typeof window !== "undefined" && window.innerWidth < 1280) {
        window.setTimeout(() => {
          const panel = storyPanelRef.current;
          if (!panel) return;
          panel.scrollIntoView({ block: "start" });
          const settledAt = window.scrollY;
          // A card above the panel can still be closing (seen once in 12 Nov's test runs: the
          // story landed 50px too high, its heading off the top). If nobody has scrolled since
          // and the panel has slid off its mark, put it back, once.
          window.setTimeout(() => {
            const top = panel.getBoundingClientRect().top;
            if (window.scrollY === settledAt && (top < 0 || top > 140)) panel.scrollIntoView({ block: "start" });
          }, 600);
        }, 250);
      }
      if (sourceStoryId) {
        void fetch(`/api/stories/${encodeURIComponent(sourceStoryId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ followUpStatus: "revisited" }),
        });
      }
      if (sourceCaptureId) {
        void fetch(`/api/daily-captures/${encodeURIComponent(sourceCaptureId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "story_ready" }),
        });
      }
      router.refresh();
      const showFirstStoryUpgradePrompt =
        data.plan === "free" &&
        data.monthlyStoryLimit === 3 &&
        data.storiesUsedThisMonth === 1 &&
        !data.appliedAccessCode &&
        typeof window !== "undefined" &&
        window.localStorage.getItem(UPGRADE_PROMPT_STORAGE_KEY) !== "dismissed";
      const shouldShowUpgradePrompt =
        data.plan === "free" &&
        data.monthlyStoryLimit === 3 &&
        data.remaining === 1 &&
        !data.appliedAccessCode &&
        typeof window !== "undefined" &&
        window.localStorage.getItem(UPGRADE_PROMPT_STORAGE_KEY) !== "dismissed";
      if (shouldShowUpgradePrompt || showFirstStoryUpgradePrompt) {
        setUpgradePromptKind(shouldShowUpgradePrompt ? "one_left" : "first_story");
        setShowUpgradePrompt(true);
      }
      // The leader card on this save (lib/leader-card.ts): never while the upgrade prompt or the
      // next-story card has the screen (they outrank it, lib/one-prompt.ts); it waits for her next save.
      if (newlySaved && accountAtLoad && !leaderAnswered.current) {
        const due = leaderCardDue(accountAtLoad.totalStories, savedThisPage.current.size, shouldShowUpgradePrompt || showFirstStoryUpgradePrompt || nextStory === "offered");
        // RR-1: only with the server's yes already in hand, so the card paints with the story and nothing moves.
        // R2 (third pass): and only THIS writing's yes; then the writing is closed, so a yes that went unused
        // here, or an answer still on its way, is never used for a later story (no stays no).
        const { withStory, next } = leaderAskAtSave(leaderEligible.current, leaderWriting.current, due);
        leaderEligible.current = next;
        if (withStory) setLeaderDue({ id: newlySaved, trigger: withStory });
      }
    } catch {
      track("app_story_error", { status: 0 });
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // The welcome card's "See my first story": pressing it writes the example
  // straight away. The press used to scroll to the Generate button and stop; on
  // 4 and 10 Nov two new signups on phones pressed it once, never pressed
  // Generate, and left inside a minute with no story.
  const [autoWriteExample, setAutoWriteExample] = useState(false);
  useEffect(() => {
    if (!autoWriteExample || loading) return;
    if (observations.trim() !== SAMPLE_OBSERVATION.trim()) return;
    setAutoWriteExample(false);
    void handleGenerate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoWriteExample, observations, loading]);

  // "My note is not in English": read it into English for the educator to check.
  const [noteOriginal, setNoteOriginal] = useState("");
  const [noteLanguage, setNoteLanguage] = useState("");
  const [noteEnglishBusy, setNoteEnglishBusy] = useState(false);
  const putNoteIntoEnglish = async () => {
    const note = observations.trim();
    if (note.length < 8 || noteEnglishBusy) return;
    setNoteEnglishBusy(true); setError("");
    try {
      const response = await fetch("/api/note-english", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ note }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { setError(data.error ?? "That did not work. Try again."); return; }
      if (data.alreadyEnglish) { setError("That note is already in English, so nothing was changed."); return; }
      setNoteOriginal(observations);
      setNoteLanguage(typeof data.language === "string" ? data.language : "");
      setObservations(data.english);
      track("app_note_english", { language: typeof data.language === "string" ? data.language.slice(0, 30) : "" });
    } catch {
      setError("That did not work. Check your connection and try again.");
    } finally { setNoteEnglishBusy(false); }
  };
  const undoNoteEnglish = () => {
    if (noteOriginal) setObservations(noteOriginal);
    setNoteOriginal(""); setNoteLanguage("");
  };

  const handleClarificationContinue = async () => {
    if (!clarification) return;

    const answers = clarification.questions.map((_, index) => (clarificationAnswers[index] ?? "").trim());
    setError("");

    if (clarificationStep < clarification.questions.length - 1) {
      setClarificationStep((step) => step + 1);
      return;
    }

    const providedAnswers = answers.filter(Boolean);
    await handleGenerate(providedAnswers, providedAnswers.length === 0);
  };

  const dismissUpgradePrompt = () => {
    setShowUpgradePrompt(false);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(UPGRADE_PROMPT_STORAGE_KEY, "dismissed");
    }
  };

  const handleSavePreferences = async () => {
    setSavingPreferences(true);
    setPreferencesMessage("");

    try {
      const response = await fetch("/api/me/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          defaultFramework: location,
          preferredTone: tone,
          depthPreference: depth,
          includeTeReoLevel: location === "NZ" ? includeTeReoLevel : "low",
          includeKowhitiWhakapae: location === "NZ" ? includeKowhitiWhakapae : false,
          includeTapasa,
          pedagogyFocus,
          centrePhilosophy,
          likedPhrases: parsePhraseList(likedPhrases),
          avoidedPhrases: parsePhraseList(avoidedPhrases),
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "Could not save settings.");
      }

      setPreferencesMessage("Saved as your default story settings.");
    } catch (preferenceError) {
      setPreferencesMessage(preferenceError instanceof Error ? preferenceError.message : "Could not save settings.");
    } finally {
      setSavingPreferences(false);
    }
  };

  /** Bring a panel under the story into view and open it, from the row beside Copy. */
  const jumpTo = (id: "family-share" | "leader-check") => {
    track(id === "family-share" ? "app_row_family" : "app_row_leader");
    const panel = document.getElementById(id);
    if (!panel) return;
    // An explicit "smooth" overrides the CSS reduced-motion rule, so ask here.
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    panel.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    // Focus the panel itself, never a button in it: when the story is already
    // shared, the first button stops sharing, and a keyboard user must not land
    // on that. Making a link or sharing is always the educator's own tap.
    window.setTimeout(() => panel.focus({ preventScroll: true }), reduce ? 0 : 400);
  };

  // Was it used (18 Nov 2026, fault P05): Copy, Edit, Regenerate and Export each
  // record the story's id and nothing else. The story panel is a private zone
  // for automatic click tracking, so these are sent from the handlers.
  const copiedStories = useRef(new Set<string>());
  const editedStories = useRef(new Set<string>());
  const regenerations = useRef(0);
  // The story she last copied: the copy pack button sits beside Copy for it
  // (lib/copy-pack.ts), and "Send this to my leader" may follow it (lib/leader-card.ts).
  const [packBesideCopy, setPackBesideCopy] = useState("");
  // One prompt at a time, one card per story (lib/one-prompt.ts). The
  // first-story prompt says "try one more": the next-story card says it
  // better, so once the card has been offered that prompt stays away.
  const upgradeWanted = showUpgradePrompt && !(upgradePromptKind === "first_story" && nextStory !== "none");
  const promptsWanted = { wall: showLimitModal, next_story: nextStory === "offered" && !editingStory, upgrade: upgradeWanted };
  // The story card that took the slot of the story on screen.
  const [promptSlot, setPromptSlot] = useState<PromptSlot>(null);
  const promptScreen = { wanted: promptsWanted, storyId, slot: promptSlot };
  const claimSlot = (prompt: "leader_card" | "review_ask", id: string) => setPromptSlot((slot) => claimPrompt(slot, id, prompt));
  // What the leader card said for each story it was asked about.
  const leaderAnswers = useRef(new Map<string, LeaderAnswer>());
  // A copy waiting for the leader card's answer before it may count toward the review ask.
  const reviewCopyWaiting = useRef("");
  // Each copy on this page (Copy or a copy pack) that counts toward the review
  // ask (lib/review-ask.ts): never while another prompt has the screen, and only
  // once the leader card has declined this story.
  const [reviewCopies, setReviewCopies] = useState(0);
  const noteReviewCopy = () => {
    const verdict = reviewCopyCounts(promptScreen, leaderAnswerOnPage(leaderAnswers.current, storyId, LEADER_PUSH_ON, leaderSeenHere));
    if (verdict === "count") setReviewCopies((n) => n + 1);
    reviewCopyWaiting.current = verdict === "wait" ? storyId : "";
  };
  const leaderDeclined = (id: string) => {
    leaderAnswered.current = true;
    leaderAnswers.current.set(id, "declined");
    if (reviewCopyWaiting.current !== id) return;
    reviewCopyWaiting.current = "";
    if (reviewCopyCounts({ ...promptScreen, storyId: id }, "declined") === "count") setReviewCopies((n) => n + 1);
  };
  // R1 (third pass, 9 Dec 2026): how the leader card mounts under the story on screen (lib/leader-card.ts
  // leaderCardMount). A saved-story card paints with its story or never; once the card has answered for a
  // story (or one was shown on this page) a fresh mount is silent, so her story put back after the wall
  // never gets it again. leaderDue is kept: it holds the card that is on screen in place.
  const leaderMount = leaderCardMount({ storyId, copied: packBesideCopy === storyId, due: leaderDue, answer: leaderAnswerOnPage(leaderAnswers.current, storyId, LEADER_PUSH_ON, leaderSeenHere) });

  const handleCopy = async () => {
    await navigator.clipboard.writeText(story);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    trackEvent("app_story_copied", { story_id: storyId || null, how: "button", first: !copiedStories.current.has(storyId) });
    copiedStories.current.add(storyId);
    setPackBesideCopy(storyId);
    noteReviewCopy();
    offerNextStory();
  };

  const handleRegenerate = () => {
    regenerations.current += 1;
    trackEvent("app_story_regenerated", { story_id: storyId || null, n: regenerations.current });
    void handleGenerate();
  };

  const handleDownload = () => {
    if (!story || typeof window === "undefined") return;
    trackEvent("app_export", { story_id: storyId || null, format: "txt" });
    const blob = new Blob([story], { type: "text/plain;charset=utf-8" });
    const url = window.URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    const safeName = (childName || "learning-story").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    anchor.href = url;
    anchor.download = `${safeName || "learning-story"}.txt`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.URL.revokeObjectURL(url);
    offerNextStory();
  };

  const handleQuillApply = async (newStory: string) => {
    setStory(newStory);
    setStoryDraft(newStory);
    setStorySaveMessage("");
    if (storyId) {
      try {
        await fetch(`/api/stories/${encodeURIComponent(storyId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ story: newStory }),
        });
        router.refresh();
      } catch {
        // Keep the change locally even if the background save hiccups.
      }
    }
  };

  const startStoryEdit = () => {
    if (!editedStories.current.has(storyId)) {
      editedStories.current.add(storyId);
      trackEvent("app_story_edit_started", { story_id: storyId || null });
    }
    setStoryDraft(story);
    setStorySaveMessage("");
    setEditingStory(true);
  };

  const cancelStoryEdit = () => {
    setStoryDraft(story);
    setEditingStory(false);
    setStorySaveMessage("");
  };

  const handleSaveStory = async () => {
    const nextStory = storyDraft.trim();
    if (nextStory.length < 20) {
      setError("Keep at least 20 characters in the learning story before saving.");
      return;
    }

    setSavingStory(true);
    setError("");
    setStorySaveMessage("");

    try {
      if (!storyId) {
        setStory(nextStory);
        setStoryDraft(nextStory);
        setEditingStory(false);
        setStorySaveMessage("Story updated here. Generate signed-in stories to save edits to history.");
        return;
      }

      const response = await fetch(`/api/stories/${encodeURIComponent(storyId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ story: nextStory }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "Could not save story edits.");
      }

      const savedStory = data.story ?? nextStory;
      setStory(savedStory);
      setStoryDraft(savedStory);
      setEditingStory(false);
      setStorySaveMessage("Saved to story history.");
      offerNextStory();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save story edits.");
    } finally {
      setSavingStory(false);
    }
  };

  const dismissFirstStoryWizard = () => {
    setShowFirstStoryWizard(false);
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem("storyloop-first-story-wizard", "dismissed");
    }
  };

  const useSampleObservation = () => {
    setMode("story");
    resetClarification();
    setObservations(SAMPLE_OBSERVATION);
    setInputMethod("sample");
    dismissFirstStoryWizard();
  };

  // The welcome card's two buttons (4 Nov 2026). All three people who signed up
  // from Facebook on 3-4 Nov tapped around this card on a phone and left without
  // finding Generate, two screens further down; and "Write my own" left the
  // example in the box with its "this is an example" label gone. Each button now
  // takes them to the next step: the Generate button, or an empty box to type in.
  const tryExampleFromWelcome = () => {
    track("app_welcome_choice", { choice: "example" });
    setMode("story");
    resetClarification();
    setObservations(SAMPLE_OBSERVATION);
    setInputMethod("sample");
    dismissFirstStoryWizard();
    setAutoWriteExample(true);
  };

  const writeOwnFromWelcome = () => {
    track("app_welcome_choice", { choice: "own" });
    setMode("story");
    resetClarification();
    if (observationsRef.current.trim() === SAMPLE_OBSERVATION.trim()) setObservations("");
    setInputMethod("typed");
    dismissFirstStoryWizard();
    // Focus inside the tap so a phone opens its keyboard; scroll once the card is gone.
    const box = document.getElementById("gen-observations") as HTMLTextAreaElement | null;
    box?.focus({ preventScroll: true });
    window.requestAnimationFrame(() => box?.scrollIntoView({ block: "center", behavior: "smooth" }));
  };

  // The welcome card's third way in: a new educator on a phone who already has
  // the note on paper. Opens the camera or photo picker inside the tap.
  const photoFromWelcome = () => {
    track("app_welcome_choice", { choice: "photo" });
    setMode("story");
    resetClarification();
    if (observationsRef.current.trim() === SAMPLE_OBSERVATION.trim()) setObservations("");
    dismissFirstStoryWizard();
    document.getElementById("notes-photo-input")?.click();
  };

  const parsePhraseList = (value: string) =>
    value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 10);

  const handleBacklogRescue = async () => {
    if (observations.trim().length < 40) {
      setError("Paste a few observations from the week so Backlog Rescue has enough to sort.");
      return;
    }

    setBacklogLoading(true);
    setError("");
    setBacklogResult(null);
    setShowBacklogUpgradeNudge(false);

    try {
      const response = await fetch("/api/backlog-rescue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ observations, framework: location }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (data.upgradeRequired) {
          setUpgradeRequired(true);
          setShowBacklogUpgradeNudge(true);
        }
        throw new Error(data.error ?? "Could not analyse backlog.");
      }
      setBacklogResult(data);
      setShowBacklogUpgradeNudge(Boolean(data.upgradeNudge));
      setInputMethod("backlog");
    } catch (backlogError) {
      setError(backlogError instanceof Error ? backlogError.message : "Could not analyse backlog.");
    } finally {
      setBacklogLoading(false);
    }
  };

  const selectBacklogItem = (item: BacklogItem) => {
    setMode("story");
    resetClarification();
    setObservations(item.storySeed || item.observation);
    setInputMethod("backlog");
    setBacklogResult(null);
    setShowBacklogUpgradeNudge(false);
  };

  const handleParentFriendlyVersion = async () => {
    if (!storyId) {
      setError("Save this signed-in story first, then create a parent-friendly version.");
      return;
    }

    setParentVersionLoading(true);
    setError("");

    try {
      const response = await fetch(`/api/stories/${encodeURIComponent(storyId)}/parent-version`, {
        method: "POST",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not create parent-friendly version.");
      setParentFriendlyVersion(data.parentVersion ?? "");
    } catch (parentError) {
      setError(parentError instanceof Error ? parentError.message : "Could not create parent-friendly version.");
    } finally {
      setParentVersionLoading(false);
    }
  };

  const handleFamilyConnectionPack = async () => {
    if (!storyId) {
      setError("Save this signed-in story first, then create a family connection pack.");
      return;
    }

    if (!hasFeatureAccess(accountPlan, "familyConnectionPack")) {
      setError("Family Connection Pack is available on Educator and Centre plans.");
      setUpgradeRequired(true);
      return;
    }

    setFamilyPackLoading(true);
    setError("");

    try {
      const response = await fetch(`/api/stories/${encodeURIComponent(storyId)}/family-pack`, {
        method: "POST",
      });
      const data = await response.json();
      if (!response.ok) {
        if (data.upgradeRequired) setUpgradeRequired(true);
        throw new Error(data.error ?? "Could not create family connection pack.");
      }
      setFamilyPack(data.familyPack ?? null);
    } catch (familyError) {
      setError(familyError instanceof Error ? familyError.message : "Could not create family connection pack.");
    } finally {
      setFamilyPackLoading(false);
    }
  };

  const stopMediaStream = () => {
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
  };

  const canUseLiveRecording = () => {
    if (typeof window === "undefined") return false;
    return window.isSecureContext && !!window.navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";
  };

  const getMicrophoneErrorMessage = (error: unknown) => {
    if (error instanceof DOMException) {
      if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
        return "Microphone permission was denied. Allow microphone access for StoryLoop and try Record again, or upload an audio file instead.";
      }
      if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
        return "No microphone was found on this device. Check your microphone and try again, or upload an audio file instead.";
      }
      if (error.name === "NotReadableError" || error.name === "TrackStartError") {
        return "Your microphone is busy or unavailable right now. Close other apps using it and try again.";
      }
      if (error.name === "SecurityError") {
        return "Microphone recording needs a secure browser session. Open StoryLoop over HTTPS and try again.";
      }
    }

    if (!canUseLiveRecording()) {
      return "This browser can't record directly here. Try Safari or Chrome on your phone, or upload an audio file instead.";
    }

    return "We couldn't access your microphone. Check browser permissions and try again, or upload an audio file instead.";
  };

  const pickRecordingType = () => {
    if (typeof window === "undefined" || typeof MediaRecorder === "undefined") return "";
    return [
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/mp4",
      "audio/mpeg",
    ].find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
  };

  const getAudioExtension = (mimeType: string) => {
    if (mimeType.includes("mp4")) return "m4a";
    if (mimeType.includes("mpeg")) return "mp3";
    return "webm";
  };

  const transcribeAudioFile = async (file: File) => {
    try {
      setTranscribing(true);
      setError("");
      setTranscriptionMessage("");
      setBillingRequired(false);

      const formData = new FormData();
      formData.append("file", file);
      formData.append("framework", location);

      const response = await fetch("/api/transcribe", {
        method: "POST",
        body: formData,
      });
      const data = await response.json();

      if (!response.ok) {
        if (data.billingRequired) {
          setBillingRequired(true);
        }
        throw new Error(data.error ?? "Voice transcription failed.");
      }

      if (data.text) {
        resetClarification();
        setObservations((previous) => (previous ? `${previous.trim()}\n${data.text}` : data.text));
        setInputMethod("voice");
        setTranscriptionMessage("Voice note added to observations. Review the text, then generate the story.");
      }
    } catch (voiceError) {
      setError(voiceError instanceof Error ? voiceError.message : "Voice transcription failed.");
    } finally {
      setTranscribing(false);
    }
  };

  const handleNotesPhotoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      setReadingPhoto(true);
      setError("");
      setTranscriptionMessage("");
      setBillingRequired(false);
      const photo = await shrinkPhoto(file);
      const formData = new FormData();
      formData.append("file", photo, "notes.jpg");
      const response = await fetch("/api/read-notes", { method: "POST", body: formData });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (data.billingRequired) setBillingRequired(true);
        throw new Error(data.error ?? "We could not read that photo just now. Try again, or type the note.");
      }
      if (data.text) {
        const unclear = Number(data.unclear) || 0;
        resetClarification();
        // An untouched example is replaced, never mixed with the educator's own notes.
        setObservations((previous) => (previous.trim() && previous.trim() !== SAMPLE_OBSERVATION.trim() ? `${previous.trim()}\n${data.text}` : data.text));
        setInputMethod("photo");
        setTranscriptionMessage(
          unclear
            ? `Notes added from your photo. ${unclear === 1 ? "One word was hard to read and is" : `${unclear} words were hard to read and are`} marked [unclear]: fix ${unclear === 1 ? "it" : "them"} before you generate.`
            : "Notes added from your photo. Check them against the paper, especially anything a child said, then generate the story.",
        );
        track("notes_photo", { ok: true, unclear });
      }
    } catch (photoError) {
      setError(photoError instanceof Error ? photoError.message : "We could not read that photo just now. Try again, or type the note.");
      track("notes_photo", { ok: false });
    } finally {
      setReadingPhoto(false);
    }
  };

  const handleAudioFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    await transcribeAudioFile(file);
  };

  const toggleRecording = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      return;
    }

    try {
      setError("");
      setTranscriptionMessage("");
      setSuggestUploadFallback(false);
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: false,
      });
      mediaStreamRef.current = stream;
      recordedChunksRef.current = [];

      const preferredType = pickRecordingType();
      const recorder = preferredType ? new MediaRecorder(stream, { mimeType: preferredType }) : new MediaRecorder(stream);

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        setRecording(false);
        setTranscribing(false);
        stopMediaStream();
        setError("We couldn't record that voice note. Please try again.");
      };

      recorder.onstop = async () => {
        setRecording(false);
        stopMediaStream();

        if (recordedChunksRef.current.length === 0) {
          return;
        }

        try {
          const mimeType = recorder.mimeType || recordedChunksRef.current[0]?.type || "audio/webm";
          const blob = new Blob(recordedChunksRef.current, { type: mimeType });
          const file = new File([blob], `storyloop-note.${getAudioExtension(mimeType)}`, { type: mimeType });
          await transcribeAudioFile(file);
        } catch (voiceError) {
          setError(voiceError instanceof Error ? voiceError.message : "Voice transcription failed.");
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);
    } catch (recordingError) {
      stopMediaStream();
      setSuggestUploadFallback(true);
      setError(getMicrophoneErrorMessage(recordingError));
    }
  };

  useEffect(() => {
    try {
      if (window.localStorage.getItem(STYLE_OPEN_KEY) === "1") setShowStyleOptions(true);
    } catch {
      /* storage blocked: start closed */
    }
  }, []);

  const toggleStyleOptions = () => {
    setShowStyleOptions((open) => {
      try {
        window.localStorage.setItem(STYLE_OPEN_KEY, open ? "0" : "1");
      } catch {
        /* optional */
      }
      return !open;
    });
  };

  const recordButtonLabel = isTouchDevice ? "Record" : "Record voice note";
  const showRecordButton = !recording && liveRecordingSupported;
  const clarificationQuestionCount = clarification?.questions.length ?? 0;
  const boundedClarificationStep = Math.min(clarificationStep, Math.max(clarificationQuestionCount - 1, 0));
  const currentClarificationQuestion = clarification?.questions[boundedClarificationStep] ?? "";
  const currentClarificationAnswer = clarificationAnswers[boundedClarificationStep] ?? "";
  const isFinalClarificationQuestion = boundedClarificationStep >= clarificationQuestionCount - 1;

  const toneLabel = TONE_OPTIONS.find(([option]) => option === tone)?.[1] ?? "Natural educator";
  const focusLabel = PEDAGOGY_OPTIONS.find(([option]) => option === pedagogyFocus)?.[1] ?? "Balanced story";
  const styleSummary = [
    toneLabel,
    `${depth.charAt(0).toUpperCase()}${depth.slice(1)}`,
    focusLabel,
    location === "NZ" ? `Te reo ${includeTeReoLevel}` : null,
    speakToChild && (location === "NZ" || location === "AU") ? "Written to the child" : null,
    educatorNames.trim() ? `Educators: ${educatorNames.trim()}` : null,
  ].filter(Boolean).join(" · ");
  // The three tabs at the top (One story, Backlog Rescue, Statement) share one
  // line even on a 320px phone, each label on one line: no icons below 420px,
  // tighter padding and smaller text below 360px, and each tab may shrink, so
  // nothing runs off the right edge.
  const writeTab =
    "flex min-h-10 min-w-0 flex-auto items-center justify-center gap-2 rounded-xl px-1.5 py-2 text-center text-xs font-bold leading-tight transition-colors min-[360px]:px-2 min-[360px]:text-sm sm:flex-none sm:px-4";
  const writeTabIcon = "hidden h-4 w-4 shrink-0 min-[420px]:block";
  const storyAction =
    "inline-flex min-h-11 flex-none items-center gap-1.5 whitespace-nowrap rounded-full border border-clay-200 bg-white px-3.5 text-xs font-semibold text-ink-700 transition-colors hover:border-clay-400 hover:text-ink-900 disabled:opacity-50 xl:min-h-9 xl:px-3";
  const segment = (active: boolean) =>
    `min-h-10 rounded-xl border px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clay-600 ${
      active ? "border-clay-700 bg-clay-700 text-paper" : "border-clay-200 bg-white text-ink-700 hover:border-clay-400"
    }`;
  const voiceStatus = recording
    ? "Recording. Press Stop when you are done and the words will appear in the box."
    : transcribing
      ? "Turning your voice note into text…"
      : transcriptionMessage
        ? ""
        : !liveRecordingSupported
          ? "Recording is not available in this browser. You can upload a voice memo instead."
          : suggestUploadFallback
            ? "If the microphone is blocked, upload a voice memo instead."
            : "";

  // The free-limit wall sits in the story panel, under the story she just
  // finished (or in place of the empty panel), never over the note box.
  const limitWall = showLimitModal ? (
    <AppLimitWall
      wall="story"
      returnTo="/generate"
      heading="You've used this month's free stories."
      line={
        story
          ? "This story is saved with the rest, and your note is still in the box. Educator gives you as many as you need."
          : "Every story you wrote is saved, and your note is still in the box. Educator gives you as many as you need."
      }
      onBeforeCheckout={keepWorkForCheckout}
      leaderStoryId={story && storyId ? storyId : undefined}
      onDismiss={() => {
        setShowLimitModal(false);
        setError("");
      }}
    />
  ) : null;

  return (
    <div className="w-full max-w-none p-4 sm:p-6 md:p-8">
      {checkoutReturn && (
        <div className="mb-4">
          <CheckoutReturn
            status={checkoutReturn.status}
            plan={checkoutReturn.plan}
            sessionId={checkoutReturn.sessionId}
            onPlan={(plan) => {
              setAccountPlan(plan);
              setShowLimitModal(false);
              setUpgradeRequired(false);
              setError("");
            }}
          />
        </div>
      )}
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-bold text-ink-900">New learning story</h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-600">
            {mode === "backlog"
              ? "Paste several rough observations. StoryLoop sorts full stories from quick updates first."
              : "Write or say what you saw. StoryLoop drafts the story with curriculum links, and you check every word before it goes anywhere."}
          </p>
        </div>
        <div className="inline-flex w-full flex-none rounded-2xl border border-clay-200 bg-white p-1 shadow-soft sm:w-fit" role="group" aria-label="What to write">
          {([
            ["story", "One story", Sparkles],
            ["backlog", "Backlog Rescue", ClipboardList],
          ] as const).map(([option, label, Icon]) => (
            <button
              key={option}
              type="button"
              aria-pressed={mode === option}
              onClick={() => {
                setMode(option);
                if (option === "backlog") {
                  setShowBacklogUpgradeNudge(true);
                }
              }}
              className={`${writeTab} ${
                mode === option ? "bg-clay-700 text-paper shadow-warm" : "text-ink-600 hover:bg-cream-50"
              }`}
            >
              <Icon className={writeTabIcon} />
              {label}
            </button>
          ))}
          {/* A different document, so a different page: the same box, drafted outcome by outcome. */}
          <Link
            href="/statement"
            data-testid="statement-tab"
            data-track="generate_statement_tab"
            className={`${writeTab} text-ink-600 hover:bg-cream-50`}
          >
            <GraduationCap className={writeTabIcon} />
            Statement
          </Link>
        </div>
      </div>

      {showFirstStoryWizard && (
        <div className="mb-6 flex flex-col gap-4 rounded-3xl border border-clay-200 bg-gradient-to-br from-cream-100 via-white to-sage-50 p-5 shadow-soft md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl bg-clay-700 text-paper">
              <Wand2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-ink-900">Your first story takes about two minutes.</h2>
              <p className="mt-1 text-sm text-ink-600">
                <span className="sm:hidden">See one written from an example note first. Then write your own, by typing, talking or a photo of your notes.</span>
                <span className="hidden sm:inline">Type a few quick points, record a voice note, photograph notes you wrote on paper, or try an example first to see what you get back.</span>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={tryExampleFromWelcome} className="btn-primary min-h-[44px] w-full justify-center py-3 text-sm sm:w-auto sm:py-2" data-testid="welcome-example">
              <span className="sm:hidden">See my first story now</span>
              <span className="hidden sm:inline">Try an example</span>
            </button>
            <button type="button" onClick={writeOwnFromWelcome} className="btn-secondary text-sm">
              Write my own
            </button>
            <button type="button" onClick={photoFromWelcome} className="btn-secondary text-sm" data-testid="welcome-photo">
              <Camera className="h-4 w-4" /> Photo of my notes
            </button>
            <button type="button" onClick={dismissFirstStoryWizard} className="btn-ghost min-h-[44px] text-sm" aria-label="Hide first story tips">
              Hide
            </button>
          </div>
        </div>
      )}

      <div className="grid min-w-0 gap-5 xl:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <div className="card p-5 sm:p-6">
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <label htmlFor="gen-observations" className="font-display text-lg font-bold text-ink-900">
                {mode === "backlog" ? "Your rough notes" : "What happened?"}
              </label>
              <span className="text-xs tabular-nums text-ink-500">
                {observations.length > 0 ? `${observations.length} characters` : "3 or 4 quick points is enough"}
              </span>
            </div>
            {/* The box is pre-filled on a first run, so say plainly that this
                is an example. Lily is not a child in their room, and a story
                written about her must never be mistaken for real documentation. */}
            {inputMethod === "sample" && observations.trim() === SAMPLE_OBSERVATION.trim() && (
              <div className="mb-2 flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50/70 p-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs leading-relaxed text-ink-700">
                  <strong className="font-semibold text-ink-900">This is an example, not one of your children.</strong>{" "}
                  Write it to see what StoryLoop does, then clear it and paste a real observation.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setObservations("");
                    setInputMethod("typed");
                    resetClarification();
                  }}
                  className="btn-secondary flex-shrink-0 px-3 py-1.5 text-xs"
                >
                  Clear and write my own
                </button>
              </div>
            )}
            <textarea id="gen-observations"
              value={observations}
              onChange={(e) => {
                setObservations(e.target.value);
                if (clarification) resetClarification();
                if (inputMethod !== "voice" && inputMethod !== "photo" && inputMethod !== "sample" && inputMethod !== "backlog") {
                  setInputMethod("typed");
                }
              }}
              onPaste={() => setInputMethod("paste")}
              rows={9}
              placeholder={placeholder}
              className="input font-mono text-sm leading-relaxed resize-y"
            />
            {/* "My note is not in English" (lib/note-language.ts): the note is read into
                English for the educator to check before any story is written from it. */}
            {noteOriginal ? (
              <div className="mt-2 rounded-xl border border-sage-200 bg-sage-50 px-3 py-2 text-xs leading-relaxed text-ink-700" data-testid="note-english-done">
                <strong className="font-semibold text-ink-900">Your note is now in English{noteLanguage ? ` (from ${noteLanguage})` : ""}.</strong>{" "}
                Check it says what you meant. Anything a child said is left exactly as they said it, with its meaning in brackets.{" "}
                <button type="button" onClick={undoNoteEnglish} className="inline-flex min-h-[44px] items-center font-semibold text-clay-700 underline decoration-clay-300 underline-offset-4 sm:min-h-0" data-testid="note-english-undo">
                  Put my own words back
                </button>
              </div>
            ) : (
              observations.trim().length >= 8 && inputMethod !== "sample" && (
                <p className="mt-1 text-xs text-ink-500">
                  {looksNonLatin(observations) ? "This note is not in English. " : "Note not in English? "}
                  <button type="button" onClick={putNoteIntoEnglish} disabled={noteEnglishBusy} className="inline-flex min-h-[44px] items-center font-semibold text-clay-700 underline decoration-clay-300 underline-offset-4 sm:min-h-0" data-testid="note-english">
                    {noteEnglishBusy ? "Putting it into English…" : "Put it into English for me to check"}
                  </button>
                </p>
              )
            )}
            <input
              id="voice-note-input"
              type="file"
              accept="audio/*,.m4a,.mp3,.mpeg,.mpga,.wav,.webm"
              className="sr-only"
              onChange={handleAudioFileChange}
            />
            <input
              id="notes-photo-input"
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={handleNotesPhotoChange}
            />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {recording && (
                <button
                  type="button"
                  onClick={toggleRecording}
                  disabled={loading || transcribing}
                  className="inline-flex min-h-10 items-center gap-2 rounded-full bg-red-600 px-4 text-sm font-semibold text-white animate-pulse"
                >
                  <Square className="h-3.5 w-3.5" /> Stop recording
                </button>
              )}
              {showRecordButton && (
                <button
                  type="button"
                  onClick={toggleRecording}
                  disabled={loading || transcribing}
                  className="inline-flex min-h-10 items-center gap-2 rounded-full border border-clay-200 bg-cream-50 px-4 text-sm font-semibold text-clay-800 transition-colors hover:border-clay-400 hover:bg-cream-100 disabled:opacity-50"
                >
                  <Mic className="h-4 w-4" /> {recordButtonLabel}
                </button>
              )}
              <label
                htmlFor="voice-note-input"
                className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors ${
                  loading || transcribing ? "pointer-events-none border-clay-100 bg-cream-50 text-ink-400" : "border-clay-200 bg-white text-ink-700 hover:border-clay-400"
                }`}
              >
                <Download className="h-4 w-4 rotate-180" /> Upload a voice memo
              </label>
              <label
                htmlFor="notes-photo-input"
                data-testid="notes-photo-button"
                className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors ${
                  loading || transcribing || readingPhoto || recording ? "pointer-events-none border-clay-100 bg-cream-50 text-ink-400" : "border-clay-200 bg-white text-ink-700 hover:border-clay-400"
                }`}
              >
                {readingPhoto ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                {readingPhoto ? "Reading your notes…" : "Photo of my notes"}
              </label>
              {observations.trim().length === 0 && !recording && !transcribing && (
                <button
                  type="button"
                  onClick={useSampleObservation}
                  className="ml-auto text-sm font-semibold text-clay-700 underline decoration-clay-300 underline-offset-2 hover:text-clay-900"
                >
                  Try an example
                </button>
              )}
            </div>
            {voiceStatus && <p className="mt-2 text-xs text-ink-500">{voiceStatus}</p>}
            <p className="mt-2 text-xs text-ink-500">
              Photo: your written notes only, never children. It is read into the box, then discarded. Nothing is saved until you generate.
            </p>
            {transcriptionMessage && (
              <p className="mt-2 rounded-lg border border-sage-100 bg-sage-50 px-3 py-2 text-xs font-semibold text-sage-700">
                {transcriptionMessage}
              </p>
            )}
            <ObservationCoach observation={observations} plan={accountPlan} framework={location} />
            {/* Phones only: the same Generate, right under the note. The main
                button sits below "Who is it about?" and the options, about three
                screens down on a phone (4 Nov 2026: new educators from Facebook's
                in-app browser typed a note and never found it). The choices below
                are optional, so their defaults are used. */}
            {mode !== "backlog" && observations.trim().length >= MIN_STORY_OBSERVATION_CHARACTERS && (
              <button
                type="button"
                onClick={() => handleGenerate()}
                disabled={loading || transcribing || readingPhoto}
                className="btn-primary mt-4 w-full py-3.5 text-base sm:hidden"
                data-testid="gen-generate-phone"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Writing your story...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" /> Generate story
                  </>
                )}
              </button>
            )}
          </div>

          <div className="card space-y-5 p-5 sm:p-6">
            <div>
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-display text-lg font-bold text-ink-900">Who is it about? <span className="text-sm font-normal text-ink-500">Optional</span></p>
                <Link href="/children" className="text-xs font-bold text-clay-700 hover:text-clay-900">
                  Manage profiles
                </Link>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="gen-learning-profile" className="label">Saved profile</label>
                  <select id="gen-learning-profile"
                    value={selectedChildId}
                    onChange={(event) => {
                      const childId = event.target.value;
                      setSelectedChildId(childId);
                      const selected = children.find((child) => child.id === childId);
                      if (selected) {
                        setChildName(selected.name);
                        setAgeGroup(selected.age_group ?? "");
                      }
                    }}
                    className="input"
                  >
                    <option value="">None</option>
                    {children.map((child) => (
                      <option key={child.id} value={child.id}>
                        {child.name}{child.age_group ? ` · ${child.age_group}` : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="gen-childs-name" className="label">Child&apos;s first name</label>
                  <input id="gen-childs-name"
                    value={childName}
                    onChange={(event) => {
                      setChildName(event.target.value);
                      if (selectedChildId) setSelectedChildId("");
                    }}
                    className="input"
                    placeholder="e.g. Ruby"
                  />
                </div>
                <div>
                  <label htmlFor="gen-age-group" className="label">Age group</label>
                  <select id="gen-age-group" value={ageGroup} onChange={(e) => setAgeGroup(e.target.value)} className="input">
                    <option value="">Choose…</option>
                    <option>0-12 months</option>
                    <option>1-2 years</option>
                    <option>2-3 years</option>
                    <option>3-4 years</option>
                    <option>4-5 years</option>
                    <option>Mixed group</option>
                  </select>
                </div>
              </div>
              {selectedChildId && (
                <p className="mt-2 text-xs leading-relaxed text-ink-500">
                  {hasFeatureAccess(accountPlan, "childContinuityProfiles") ? (
                    <>Their interests and {location === "NZ" ? "whānau" : "family"} aspirations help shape the story, without being treated as evidence from today.</>
                  ) : (
                    <>
                      This story uses their name and age. Educator Pro also carries interests, family context, home languages and recent learning into each story.
                      <Link href="/billing?feature=child-continuity" className="ml-1 font-bold text-clay-700 hover:text-clay-900">Compare Pro</Link>
                    </>
                  )}
                </p>
              )}
            </div>

            <div>
              <p className="label">Curriculum</p>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Curriculum">
                {(["AU", "NZ", "UK", "IE"] as const).map((framework) => (
                  <button
                    key={framework}
                    type="button"
                    aria-pressed={location === framework}
                    onClick={() => chooseFramework(framework)}
                    className={segment(location === framework)}
                  >
                    {FRAMEWORK_LABELS[framework].picker}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-clay-100 bg-cream-50/60">
              <button
                type="button"
                aria-expanded={showStyleOptions}
                aria-controls="gen-style-options"
                onClick={() => toggleStyleOptions()}
                className="flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left hover:bg-cream-50"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-ink-900">Style and extras</span>
                  <span className="mt-0.5 block truncate text-xs text-ink-500">{styleSummary}</span>
                </span>
                <span className="flex-none text-xs font-bold text-clay-700">{showStyleOptions ? "Done" : "Change"}</span>
              </button>
              {showStyleOptions && (
                <div id="gen-style-options" className="space-y-5 border-t border-clay-100 px-4 pb-4 pt-4">
                  <div>
                    <p className="label">Tone</p>
                    <div className="grid grid-cols-2 gap-2" role="group" aria-label="Tone">
                      {TONE_OPTIONS.map(([option, label]) => (
                        <button key={option} type="button" aria-pressed={tone === option} onClick={() => setTone(option)} className={segment(tone === option)}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="label">Length</p>
                    <div className="grid grid-cols-3 gap-2" role="group" aria-label="Length">
                      {(["concise", "balanced", "detailed"] as const).map((option) => (
                        <button key={option} type="button" aria-pressed={depth === option} onClick={() => setDepth(option)} className={`${segment(depth === option)} capitalize`}>
                          {option}
                        </button>
                      ))}
                    </div>
                  </div>
                  {(location === "NZ" || location === "AU") && (
                    <div>
                      <p className="label">Write the story</p>
                      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Write the story">
                        <button type="button" aria-pressed={!speakToChild} onClick={() => setSpeakToChild(false)} className={segment(!speakToChild)}>
                          About the child
                        </button>
                        <button type="button" aria-pressed={speakToChild} onClick={() => setSpeakToChild(true)} className={segment(speakToChild)} data-testid="speak-to-child">
                          To the child
                        </button>
                      </div>
                      <p className="mt-1.5 text-xs text-ink-500">
                        {speakToChild ? "Reads like: “Ruby, you poured the water into three cups…” Good for reading with the child." : "Reads like: “Ruby poured the water into three cups…”"}
                      </p>
                    </div>
                  )}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="gen-pedagogy-focus" className="label">Focus</label>
                      <select id="gen-pedagogy-focus"
                        value={pedagogyFocus}
                        onChange={(event) => setPedagogyFocus(normalizePedagogyFocus(event.target.value))}
                        className="input"
                      >
                        {PEDAGOGY_OPTIONS.map(([option, label]) => (
                          <option key={option} value={option}>{label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="gen-educator-or-staff-names-optional" className="label">Educator names</label>
                      <input id="gen-educator-or-staff-names-optional"
                        value={educatorNames}
                        onChange={(event) => setEducatorNames(event.target.value)}
                        className="input"
                        placeholder="e.g. Sarah, Moana"
                      />
                    </div>
                  </div>
                  <p className="-mt-2 text-xs text-ink-500">
                    Names let the story say &ldquo;Sarah noticed…&rdquo; instead of &ldquo;we noticed…&rdquo;. The focus shapes the reflection without forcing curriculum claims.
                  </p>
                  {location === "NZ" && (
                    <div>
                      <p className="label">Te reo Māori</p>
                      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Te reo Māori">
                        {(["low", "medium", "high"] as const).map((option) => (
                          <button key={option} type="button" aria-pressed={includeTeReoLevel === option} onClick={() => setIncludeTeReoLevel(option)} className={`${segment(includeTeReoLevel === option)} capitalize`}>
                            {option}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="grid gap-2 sm:grid-cols-2">
                    {location === "NZ" && (
                      <label className="flex items-start gap-2 rounded-xl border border-clay-200 bg-white p-3 text-xs text-ink-700">
                        <input
                          type="checkbox"
                          checked={includeKowhitiWhakapae}
                          onChange={(event) => setIncludeKowhitiWhakapae(event.target.checked)}
                          className="mt-0.5 h-4 w-4 flex-none accent-clay-700"
                        />
                        <span>
                          <span className="block font-bold text-ink-900">Kōwhiti Whakapae links</span>
                          Only when social and emotional, language, or maths noticing is relevant.
                        </span>
                      </label>
                    )}
                    <label className="flex items-start gap-2 rounded-xl border border-clay-200 bg-white p-3 text-xs text-ink-700">
                      <input
                        type="checkbox"
                        checked={includeTapasa}
                        onChange={(event) => setIncludeTapasa(event.target.checked)}
                        className="mt-0.5 h-4 w-4 flex-none accent-clay-700"
                      />
                      <span>
                        <span className="block font-bold text-ink-900">Tapasā lens</span>
                        Only when Pacific identity, {location === "NZ" ? "whānau" : "family"}, language or culture is actually present.
                      </span>
                    </label>
                  </div>
                  <div className="rounded-xl border border-clay-200 bg-white p-4">
                    <button
                      type="button"
                      aria-expanded={showCentreVoice}
                      onClick={() => setShowCentreVoice((value) => !value)}
                      className="flex w-full items-center justify-between gap-3 text-left"
                    >
                      <span>
                        <span className="flex items-center gap-2 text-sm font-bold text-ink-900">
                          <Users className="h-4 w-4 text-clay-700" /> Your centre&apos;s voice
                        </span>
                        <span className="mt-1 block text-xs leading-relaxed text-ink-500">
                          Your philosophy and words you like or avoid. It shapes tone, not evidence.
                        </span>
                      </span>
                      <span className="flex-none text-xs font-bold text-clay-700">{showCentreVoice ? "Hide" : "Set up"}</span>
                    </button>
                    {showCentreVoice && (
                      <div className="mt-4 space-y-3">
                        <div>
                          <label htmlFor="gen-centre-philosophy-or-room-voice" className="label">Centre philosophy or room voice</label>
                          <textarea id="gen-centre-philosophy-or-room-voice"
                            value={centrePhilosophy}
                            onChange={(event) => setCentrePhilosophy(event.target.value)}
                            rows={4}
                            className="input resize-none text-sm leading-relaxed"
                            placeholder={location === "NZ"
                              ? "Example: We value child agency, connection with whānau, outdoor inquiry, and calm practical language."
                              : "Example: We value child agency, family partnership, outdoor inquiry, and calm practical language."
                            }
                          />
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label htmlFor="gen-words-or-phrases-you-like" className="label">Words or phrases you like</label>
                            <input id="gen-words-or-phrases-you-like"
                              value={likedPhrases}
                              onChange={(event) => setLikedPhrases(event.target.value)}
                              className="input"
                              placeholder="working theories, ako, confident learner"
                            />
                          </div>
                          <div>
                            <label htmlFor="gen-words-or-phrases-to-avoid" className="label">Words or phrases to avoid</label>
                            <input id="gen-words-or-phrases-to-avoid"
                              value={avoidedPhrases}
                              onChange={(event) => setAvoidedPhrases(event.target.value)}
                              className="input"
                              placeholder="beautiful moment, demonstrated"
                            />
                          </div>
                        </div>
                        <p className="text-xs leading-relaxed text-ink-500">
                          Centre plans share this across the team.
                          <Link href="/billing?offer=activation" className="ml-1 font-bold text-clay-700 hover:text-clay-900">
                            See centre options
                          </Link>
                        </p>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col gap-2 border-t border-clay-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-ink-500">These apply to this story. Save them to start with them every time.</p>
                    <button
                      type="button"
                      onClick={handleSavePreferences}
                      disabled={savingPreferences}
                      className="btn-secondary px-4 py-2 text-xs disabled:opacity-50"
                    >
                      {savingPreferences ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                      Save as my defaults
                    </button>
                  </div>
                  {preferencesMessage && <p className="text-xs text-clay-700">{preferencesMessage}</p>}
                </div>
              )}
            </div>

            {mode === "backlog" ? (
              <button type="button" onClick={handleBacklogRescue} disabled={backlogLoading || loading || transcribing || observations.length < 40} className="btn-primary w-full py-4 text-base">
                {backlogLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Sorting your backlog...
                  </>
                ) : (
                  <>
                    <ClipboardList className="h-4 w-4" /> Analyse backlog
                  </>
                )}
              </button>
            ) : (
              <div>
                <button
                  id="gen-generate"
                  type="button"
                  onClick={() => handleGenerate()}
                  disabled={loading || transcribing || readingPhoto || observations.trim().length < MIN_STORY_OBSERVATION_CHARACTERS}
                  className="btn-primary w-full py-4 text-base"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Writing your story...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" /> Generate story
                    </>
                  )}
                </button>
                {!loading && observations.trim().length > 0 && observations.trim().length < MIN_STORY_OBSERVATION_CHARACTERS && (
                  <p className="mt-2 text-center text-xs text-ink-500">Add a little more about what happened to write the story.</p>
                )}
              </div>
            )}
          </div>

          {showBacklogUpgradeNudge && mode === "backlog" && (
            <div className="rounded-2xl border border-clay-200 bg-white p-4 shadow-soft">
              <p className="text-xs font-bold uppercase tracking-wider text-clay-600">Centre-ready workflow</p>
              <p className="mt-1 text-sm text-ink-700">
                Backlog Rescue is built for educators catching up across a week. Centre plans make this easier to roll out across teams.
              </p>
              <Link href="/billing?offer=activation" className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-clay-700 hover:text-clay-900">
                See upgrade options <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          )}

          {backlogResult && (
            <div className="rounded-3xl border border-sage-200 bg-gradient-to-br from-sage-50 via-white to-cream-50 p-5 shadow-soft">
              <div className="mb-4 flex items-start gap-3">
                <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-2xl bg-sage-700 text-paper">
                  <ClipboardList className="h-5 w-5" />
                </div>
                <div>
                  <p className="section-title mb-1">Backlog Rescue plan</p>
                  <h3 className="font-display text-xl font-bold text-ink-900">{backlogResult.summary || "Here is a practical order to tackle these notes."}</h3>
                  {backlogResult.nextBestAction && <p className="mt-1 text-xs text-ink-600">{backlogResult.nextBestAction}</p>}
                </div>
              </div>
              <div className="space-y-3">
                {backlogResult.items.map((item) => (
                  <div key={item.id} className="rounded-2xl border border-clay-100 bg-white p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="mb-2 flex flex-wrap gap-1.5">
                          <span className="rounded-full bg-clay-100 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-clay-700">
                            {item.priority} priority
                          </span>
                          <span className="rounded-full bg-sage-50 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-sage-700">
                            {item.recommendation.replace("_", " ")}
                          </span>
                        </div>
                        <p className="font-display text-base font-bold text-ink-900">{item.suggestedTitle || "Observation"}</p>
                        <p className="mt-1 text-xs leading-relaxed text-ink-600">{item.reason}</p>
                        {item.frameworkHint && <p className="mt-2 text-xs text-clay-700">{item.frameworkHint}</p>}
                      </div>
                      {item.recommendation !== "skip" && (
                        <button onClick={() => selectBacklogItem(item)} className="btn-secondary flex-shrink-0 px-3 py-2 text-xs">
                          Draft this one <ArrowRight className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* One prompt at a time (lib/one-prompt.ts): never beside the wall or the next-story card. */}
          {upgradeWanted && mayShowPrompt("upgrade", promptScreen) && (
            <div className="rounded-2xl border border-clay-200 bg-cream-50 p-4 shadow-soft">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-clay-600 uppercase tracking-wider mb-1">
                    {upgradePromptKind === "one_left" ? "1 free story left this month" : "First story created"}
                  </p>
                  <p className="text-sm text-ink-700">
                    {upgradePromptKind === "one_left"
                      ? oneLeftPriceLine
                        ? `You can use your final free story, or start Educator when you are ready: ${oneLeftPriceLine}`
                        : "You can use your final free story, or start Educator when you are ready."
                      : "Try one more real observation while the workflow is fresh. If it keeps saving time, the Educator plan removes the monthly story limit."}
                  </p>
                  <Link href="/billing?offer=activation" className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-clay-700 hover:text-clay-900">
                    {upgradePromptKind === "one_left" ? "See the offer" : "See plan options"} <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
                <button
                  onClick={dismissUpgradePrompt}
                  className="w-7 h-7 rounded-lg border border-clay-200 bg-white flex items-center justify-center text-ink-500 hover:text-ink-900"
                  aria-label="Dismiss upgrade reminder"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}

          {error && !showLimitModal && (
            <div className="flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-100 rounded-xl px-4 py-3">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <div>
                <p>{error}</p>
                {upgradeRequired && (
                  <Link href="/billing" className="font-bold underline mt-1 inline-block">
                    Upgrade now →
                  </Link>
                )}
                {billingRequired && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Link href="/billing" className="font-bold underline">
                      Fix payment →
                    </Link>
                    <Link href="/support" className="font-bold underline">
                      Contact support →
                    </Link>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div ref={storyPanelRef} className="scroll-mt-20 story-safe card-warm flex min-h-[220px] min-w-0 max-w-full flex-col overflow-hidden p-4 sm:min-h-[280px] sm:p-6 md:min-h-[420px] xl:sticky xl:top-4 xl:min-h-[500px]">
          <div className="mb-4 flex flex-col gap-3 2xl:flex-row 2xl:items-center 2xl:justify-between">
            <p className="section-title whitespace-nowrap">Your learning story</p>
            {story && (
              /* One line to swipe on a phone, so the story starts higher; wrapped from tablet width up.
                 Ordered by what people do with a finished story: copy it, share it, have it checked.
                 Below sm the right edge fades, so it reads as "more this way"; the right padding lets the
                 last button scroll clear of the fade. */
              <div
                role="toolbar"
                aria-label="What to do with this story"
                className="-mx-1 flex min-w-0 max-w-full items-center gap-2 overflow-x-auto pb-1 pl-1 pr-10 [mask-image:linear-gradient(to_right,#000_calc(100%-2.5rem),transparent)] [scrollbar-width:none] sm:flex-wrap sm:overflow-visible sm:px-1 sm:[mask-image:none] [&::-webkit-scrollbar]:hidden"
                data-testid="story-actions"
              >
                <button type="button" onClick={handleCopy} className={storyAction}>
                  {copied ? <Check className="w-3 h-3 text-sage-600" /> : <Copy className="w-3 h-3" />}
                  {copied ? "Copied" : "Copy"}
                </button>
                {/* Once she has copied: the same story laid out for her centre's app, right beside Copy. */}
                {showCopyPackBeside({ plan: accountPlan, storyId, copiedStoryId: packBesideCopy }) && (
                  <CopyPackButton storyId={storyId} targetId="copy-pack" className={storyAction} />
                )}
                {storyId && (
                  <>
                    {/* The two things worth doing with a finished story sat a screen below it, where nobody scrolled. */}
                    <button type="button" onClick={() => jumpTo("family-share")} className={storyAction} data-testid="row-share-family">
                      <Heart className="w-3 h-3" /> Share with family
                    </button>
                    <button type="button" onClick={() => jumpTo("leader-check")} className={storyAction} data-testid="row-ask-leader">
                      <UserCheck className="w-3 h-3" /> Send to my leader
                    </button>
                  </>
                )}
                <button type="button" onClick={startStoryEdit} disabled={editingStory || savingStory} className={storyAction}>
                  <Pencil className="w-3 h-3" /> Edit
                </button>
                <button type="button" onClick={handleRegenerate} className={storyAction}>
                  <RefreshCw className="w-3 h-3" /> Regenerate
                </button>
                <button type="button" onClick={handleDownload} className={storyAction}>
                  <Download className="w-3 h-3" /> Export
                </button>
                <button type="button" onClick={handleParentFriendlyVersion} disabled={parentVersionLoading || !storyId} className={storyAction}>
                  {parentVersionLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <MessageCircleHeart className="w-3 h-3" />}
                  Family version
                </button>
                <button type="button" onClick={handleFamilyConnectionPack} disabled={familyPackLoading || !storyId} className={storyAction}>
                  {familyPackLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : hasFeatureAccess(accountPlan, "familyConnectionPack") ? <Sparkles className="w-3 h-3" /> : <LockKeyhole className="w-3 h-3" />}
                  Family pack
                </button>
              </div>
            )}
          </div>

          {/* "Send this to my leader" (lib/leader-card.ts): only after she copies this story, or (F5, LEADER_PUSH_ON)
              when this story was saved from her third on with the screen free; in the page, never over it, once ever.
              It takes the story's one prompt slot (lib/one-prompt.ts). A saved-story card comes pre-approved (RR-1):
              the server said yes while the story was written, so it paints with the story, or never (R1: a remount
              is silent). While the card renders nothing (asking, silent, or the server said no) the wrapper is
              empty and takes no space (RR-3). */}
          {leaderMount && !loading && (
            <div className="mb-4 min-w-0 empty:hidden" hidden={!mayShowPrompt("leader_card", promptScreen)}>
              <LeaderCard
                key={storyId}
                storyId={storyId}
                canShow={mayShowPrompt("leader_card", promptScreen)}
                onShown={() => {
                  leaderAnswered.current = true;
                  leaderAnswers.current.set(storyId, "shown");
                  markLeaderCardSeen(accountAtLoad?.id);
                  claimSlot("leader_card", storyId);
                }}
                onDeclined={() => leaderDeclined(storyId)}
                onChecking={(busy) => { leaderCopyChecks.current += busy ? 1 : -1; }}
                onSend={() => jumpTo("leader-check")}
                trigger={leaderMount.trigger}
                mode={leaderMount.mode}
              />
            </div>
          )}

          {/* The review ask, right under Copy at the moment she copies (lib/review-ask.ts).
              Outside the branches below and never keyed, so it stays mounted through
              Regenerate: a half-written review survives a new story. Hidden, not
              removed, while a story is being written, another prompt has the
              screen, or another card holds this story's slot (lib/one-prompt.ts). */}
          <div hidden={loading || !story || !mayShowPrompt("review_ask", promptScreen)}>
            <StoryReviewAsk storyId={storyId} copies={reviewCopies} onShown={(id) => claimSlot("review_ask", id)} />
          </div>

          {loading ? (
            <div className="flex-1 flex flex-col items-center justify-center px-4 text-center">
              <Loader2 className="w-10 h-10 animate-spin text-clay-500 mb-4" />
              <p className="font-display text-lg font-bold text-ink-900 mb-1">Writing your learning story…</p>
              <p className="min-h-[20px] text-sm font-semibold text-clay-700 transition-all">{GENERATION_STEPS[loadingStep]}</p>
              <p className="mt-2 text-xs text-ink-500">Shaping your notes into a polished, evidence-led story — this can take up to a minute, usually less. Worth the wait.</p>
            </div>
          ) : clarification ? (
            <div className="flex min-h-0 flex-1 flex-col justify-center overflow-y-auto rounded-3xl border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-cream-50 p-5 shadow-soft">
              <div className="mb-4 flex items-start gap-3">
                <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl bg-amber-600 text-white">
                  <AlertCircle className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="section-title mb-1">Optional context</p>
                  <h2 className="font-display text-2xl font-bold text-ink-900">Add only what you know.</h2>
                  <p className="mt-1 text-sm leading-relaxed text-ink-600">
                    {clarification.reason} The questions are optional, this has not used a story credit, and your original observation is unchanged.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-amber-100 bg-white p-4 shadow-soft">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-amber-800">
                    Question {boundedClarificationStep + 1}/{clarificationQuestionCount}
                  </span>
                  <span className="text-xs font-semibold text-ink-500">Skip anything you did not observe.</span>
                </div>
                <label className="block text-sm font-bold leading-relaxed text-ink-900" htmlFor="clarification-answer">
                  {currentClarificationQuestion}
                </label>
                <textarea
                  id="clarification-answer"
                  value={currentClarificationAnswer}
                  onChange={(event) => updateClarificationAnswer(boundedClarificationStep, event.target.value)}
                  rows={5}
                  autoFocus
                  className="input mt-3 resize-none text-sm leading-relaxed"
                  placeholder="Type the answer here. Keep it factual and brief."
                />
              </div>

              {clarificationQuestionCount > 1 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {clarification.questions.map((question, index) => {
                    const answered = Boolean((clarificationAnswers[index] ?? "").trim());
                    const questionButtonClass = [
                      "rounded-full border px-3 py-1.5 text-xs font-bold transition-all",
                      boundedClarificationStep === index
                        ? "border-amber-600 bg-amber-600 text-white"
                        : answered
                          ? "border-sage-200 bg-sage-50 text-sage-700"
                          : "border-clay-200 bg-white text-ink-500",
                    ].join(" ");
                    return (
                      <button
                        key={question}
                        type="button"
                        onClick={() => setClarificationStep(index)}
                        className={questionButtonClass}
                      >
                        {index + 1}/{clarificationQuestionCount}{answered ? " done" : ""}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={() => handleGenerate([], true)}
                  className="btn-ghost justify-center px-4 py-2 text-xs"
                >
                  Write with what I have
                </button>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setClarificationStep((step) => Math.max(0, step - 1))}
                    disabled={boundedClarificationStep === 0}
                    className="btn-secondary justify-center px-4 py-2 text-xs disabled:opacity-40"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={handleClarificationContinue}
                    className="btn-primary justify-center px-5 py-2.5 text-sm"
                  >
                    {isFinalClarificationQuestion
                      ? clarificationAnswers.some((answer) => answer.trim())
                        ? "Generate with these details"
                        : "Write story now"
                      : currentClarificationAnswer.trim()
                        ? "Save and next"
                        : "Skip question"}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ) : story ? (
            <div className="story-safe flex min-w-0 max-w-full flex-1 flex-col">
              {basicDraft && (
                <div role="status" className="mb-4 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
                  <AlertCircle className="mt-0.5 h-4 w-4 flex-none text-amber-700" />
                  <p className="text-sm leading-relaxed text-ink-800">
                    <strong className="font-semibold text-ink-900">Our AI writer is unavailable right now,</strong> so this is a
                    simpler draft built only from your note. Press Regenerate in a few minutes for the full draft.
                  </p>
                </div>
              )}
              {WORDS_KEPT_ON && !editingStory && storyNote.id === storyId && storyId && (
                <WordsKept storyId={storyId} story={story} note={storyNote.note} where="generate" />
              )}
              {editingStory ? (
                <div className="flex-1 flex flex-col gap-3">
                  <textarea
                    value={storyDraft}
                    onChange={(event) => setStoryDraft(event.target.value)}
                    className="input story-safe min-h-[320px] flex-1 resize-y leading-relaxed font-display text-base"
                    aria-label="Edit generated learning story"
                  />
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <p className="text-xs text-ink-500">
                      Adjust wording, add teacher voice, then save. Your history copy updates too.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button onClick={cancelStoryEdit} disabled={savingStory} className="btn-secondary px-4 py-2 text-xs">
                        Cancel
                      </button>
                      <button onClick={handleSaveStory} disabled={savingStory || storyDraft.trim().length < 20} className="btn-primary px-4 py-2 text-xs disabled:opacity-50">
                        {savingStory ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                        Save story
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex-1">
                  <QuillAssistant
                    story={story}
                    storyId={storyId || undefined}
                    childId={selectedChildId || undefined}
                    framework={location}
                    childName={childName || undefined}
                    plan={accountPlan}
                    onApply={handleQuillApply}
                  />
                </div>
              )}
              {storySaveMessage && !editingStory && (
                <p className="mt-3 text-xs font-semibold text-sage-700 bg-sage-50 border border-sage-100 rounded-lg px-3 py-2">
                  {storySaveMessage}
                </p>
              )}
              {/* Right under her first story, once she has taken it away: the next one in one tap. */}
              {promptsWanted.next_story && mayShowPrompt("next_story", promptScreen) && (
                <NextStoryCard card={nextStoryCard({ childName, fromExample: firstNoteWasExample.current })} onChoose={startNextStory} />
              )}
              {limitWall && <div className="mt-4">{limitWall}</div>}

              <StoryIntelligence
                evidenceAnchors={evidenceAnchors}
                educatorChecks={educatorChecks}
                pedagogyLinks={pedagogyLinks}
                frameworkEvidence={frameworkEvidence}
                storyQuality={storyQuality ?? undefined}
                privacyGuardian={privacyGuardian ?? undefined}
                plan={accountPlan}
                familyQuestion={familyQuestion}
                followUpPrompt={followUpPrompt}
              />

              <div id="copy-pack" tabIndex={-1} className="scroll-mt-24 rounded-3xl focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clay-600">
              <ExportPackPanel
                storyId={storyId || undefined}
                plan={accountPlan}
                childName={childName}
                ageGroup={ageGroup}
                story={story}
                storyTitle={storyTitle}
                observations={observations}
                learningSummary={learningSummary}
                curriculumLinks={curriculumLinks}
                outcomes={outcomes}
                nextSteps={nextSteps}
                familyQuestion={familyQuestion}
                framework={location}
                onTakenAway={offerNextStory}
                onCopied={noteReviewCopy}
              />
              </div>

              {parentFriendlyVersion && (
                <div className="story-safe mt-5 max-w-full overflow-hidden rounded-3xl border border-clay-200 bg-white p-5 shadow-soft">
                  <p className="mb-2 flex items-center gap-2 text-xs font-bold text-ink-900">
                    <MessageCircleHeart className="h-4 w-4 text-clay-700" /> Parent-friendly version
                  </p>
                  <p className="story-safe whitespace-pre-wrap text-sm leading-relaxed text-ink-700">{parentFriendlyVersion}</p>
                  <button
                    onClick={() => navigator.clipboard.writeText(parentFriendlyVersion)}
                    className="btn-secondary mt-4 px-3 py-2 text-xs"
                  >
                    <Copy className="h-3 w-3" /> Copy family version
                  </button>
                </div>
              )}

              {familyPack && (
                <div className="story-safe mt-5 max-w-full overflow-hidden rounded-3xl border border-sage-200 bg-gradient-to-br from-sage-50 via-white to-cream-50 p-5 shadow-soft">
                  <p className="mb-2 flex items-center gap-2 text-xs font-bold text-ink-900">
                    <Sparkles className="h-4 w-4 text-clay-700" /> Family Connection Pack
                  </p>
                  <div className="grid gap-3 text-sm text-ink-700">
                    {[
                      ["Family message", familyPack.familyMessage],
                      ["Question to ask", familyPack.familyQuestion],
                      ["Home connection", familyPack.homeConnection],
                      ["Photo caption", familyPack.photoCaption],
                      ["Pickup handover", familyPack.handoverNote],
                      ["Teacher check", familyPack.teacherCheck],
                    ].filter(([, value]) => value).map(([label, value]) => (
                      <div key={label} className="min-w-0 rounded-2xl border border-clay-100 bg-white p-3">
                        <p className="mb-1 text-xs font-bold uppercase tracking-wider text-clay-600">{label}</p>
                        <p className="leading-relaxed">{value}</p>
                      </div>
                    ))}
                  </div>
                  <button
                    onClick={() => navigator.clipboard.writeText(
                      [
                        `Family message:\n${familyPack.familyMessage}`,
                        `Question to ask:\n${familyPack.familyQuestion}`,
                        `Home connection:\n${familyPack.homeConnection}`,
                        `Photo caption:\n${familyPack.photoCaption}`,
                        `Pickup handover:\n${familyPack.handoverNote}`,
                        `Teacher check:\n${familyPack.teacherCheck}`,
                      ].filter(Boolean).join("\n\n")
                    )}
                    className="btn-secondary mt-4 px-3 py-2 text-xs"
                  >
                    <Copy className="h-3 w-3" /> Copy family pack
                  </button>
                </div>
              )}

              {/* key: a new story starts with a fresh panel, never the last story's link. */}
              {storyId && (
                <div id="leader-check" tabIndex={-1} className="scroll-mt-24 rounded-2xl focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clay-600">
                  <LeaderCheck key={storyId} storyId={storyId} refreshKey={story} />
                </div>
              )}
              {storyId && (
                <div id="family-share" tabIndex={-1} className="scroll-mt-24 rounded-2xl focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clay-600">
                  <FamilyShare key={`family-${storyId}`} storyId={storyId} childName={childName} />
                </div>
              )}

              <FamilyTranslationPanel storyId={storyId} plan={accountPlan} />

              {(learningSummary ||
                outcomes.length > 0 ||
                curriculumLinks.length > 0 ||
                frameworkEvidence.length > 0 ||
                childVoice ||
                learningDispositions.length > 0 ||
                socialEmotionalLinks.length > 0 ||
                culturalConnections.length > 0 ||
                assumptions.length > 0 ||
                nextSteps.length > 0 ||
                whanauConnection ||
                remaining !== "") && (
                <div className="story-safe mt-5 space-y-4 border-t border-clay-200 pt-5">
                  {learningSummary && (
                    <div>
                      <p className="text-xs font-bold text-clay-600 uppercase tracking-wider mb-1.5">What this learning shows</p>
                      <p className="text-sm text-ink-700">{learningSummary}</p>
                    </div>
                  )}

                  {outcomes.length > 0 && (
                    <div>
                      <p className="text-xs font-bold text-clay-600 uppercase tracking-wider mb-1.5">Linked outcomes</p>
                      <div className="flex gap-1.5 flex-wrap">
                        {outcomes.map((outcome) => (
                          <span key={outcome} className="max-w-full break-words rounded-md border border-clay-200 bg-white px-2 py-1 font-mono text-xs text-clay-700">
                            {outcome}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {curriculumLinks.length > 0 && (
                    <div>
                      <p className="text-xs font-bold text-clay-600 uppercase tracking-wider mb-1.5">Curriculum link</p>
                      <ul className="space-y-1 text-sm text-ink-700">
                        {curriculumLinks.map((item) => (
                          <li key={item}>• {item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {frameworkEvidence.length > 0 && (
                    <div>
                      <p className="text-xs font-bold text-clay-600 uppercase tracking-wider mb-1.5">Why these links fit</p>
                      <ul className="space-y-1 text-sm text-ink-700">
                        {frameworkEvidence.map((item) => (
                          <li key={item}>• {item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {childVoice && (
                    <div>
                      <p className="text-xs font-bold text-clay-600 uppercase tracking-wider mb-1.5">Child&apos;s voice</p>
                      <p className="text-sm text-ink-700">{childVoice}</p>
                    </div>
                  )}

                  {learningDispositions.length > 0 && (
                    <div>
                      <p className="text-xs font-bold text-clay-600 uppercase tracking-wider mb-1.5">Learning dispositions</p>
                      <div className="flex gap-1.5 flex-wrap">
                        {learningDispositions.map((item) => (
                          <span key={item} className="max-w-full break-words rounded-md border border-clay-200 bg-cream-50 px-2 py-1 font-mono text-xs text-clay-700">
                            {item}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {socialEmotionalLinks.length > 0 && (
                    <div>
                      <p className="text-xs font-bold text-clay-600 uppercase tracking-wider mb-1.5">Social and emotional learning</p>
                      <div className="flex gap-1.5 flex-wrap">
                        {socialEmotionalLinks.map((item) => (
                          <span key={item} className="max-w-full break-words rounded-md border border-sage-100 bg-sage-50 px-2 py-1 font-mono text-xs text-sage-700">
                            {item}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {culturalConnections.length > 0 && (
                    <div>
                      <p className="text-xs font-bold text-clay-600 uppercase tracking-wider mb-1.5">Cultural and language links</p>
                      <ul className="space-y-1 text-sm text-ink-700">
                        {culturalConnections.map((item) => (
                          <li key={item}>• {item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {nextSteps.length > 0 && (
                    <div>
                      <p className="text-xs font-bold text-clay-600 uppercase tracking-wider mb-1.5">Possible next steps</p>
                      <ul className="space-y-1 text-sm text-ink-700">
                        {nextSteps.map((item) => (
                          <li key={item}>• {item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {assumptions.length > 0 && (
                    <div>
                      <p className="text-xs font-bold text-clay-600 uppercase tracking-wider mb-1.5">Assumptions or gaps</p>
                      <ul className="space-y-1 text-sm text-ink-700">
                        {assumptions.map((item) => (
                          <li key={item}>• {item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {whanauConnection && (
                    <div>
                      <p className="text-xs font-bold text-clay-600 uppercase tracking-wider mb-1.5">
                        {location === "NZ" ? "Family or whānau link" : "Family link"}
                      </p>
                      <p className="text-sm text-ink-700">{whanauConnection}</p>
                    </div>
                  )}

                  {remaining !== "" && (
                    <p className="text-xs text-ink-500">
                      {typeof remaining === "string" ? remaining : `${remaining} stories remaining this month`}
                    </p>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 px-0 py-1 sm:p-2">
              {limitWall}
              <div hidden={Boolean(limitWall)} className="w-full rounded-2xl border border-clay-100 bg-white/75 p-4 text-left shadow-soft sm:ml-auto sm:max-w-sm">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-cream-100 text-clay-700">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-display text-base font-bold text-ink-900">Ready when you are</p>
                    <p className="mt-1 text-sm leading-relaxed text-ink-500">
                      Add real observation notes, then generate. If more context is genuinely needed, questions will appear here without changing your notes.
                    </p>
                  </div>
                </div>
              </div>
              {/* After a wall on an earlier visit: one quiet line, away from the note box. */}
              {mayShowPrompt("price_reminder", promptScreen) && !checkoutReturn && <PriceReminder free={accountAtLoad !== null && accountPlan === "free"} returnTo="/generate" className="mt-3 w-full sm:ml-auto sm:max-w-sm" />}
            </div>
          )}
        </div>
      </div>

    </div>
  );
}
