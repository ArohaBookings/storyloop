/**
 * The run: one story after another for a whole room (22 December 2026, switch
 * WHOLE_ROOM_ON). A pure state machine, so what matters can be proved without
 * a browser (tests/room-run.test.ts):
 *  - never two stories being written at once;
 *  - never the same child's story twice, unless they ask for it again;
 *  - one that fails holds up nobody else;
 *  - past the free stories, the rest are kept, not lost.
 * The writing itself is /api/generate, exactly as for a single story, called by
 * components/app/room/useRoom.ts.
 */
export type ItemStatus = "waiting" | "writing" | "written" | "failed" | "kept";

export type RunItem = {
  key: string;
  name: string;
  childId: string | null;
  /** What the story is written from: this child's lines, as the educator checked them. */
  note: string;
  status: ItemStatus;
  storyId: string | null;
  /** Read by the educator: "Looks right", a copy, or an edit. */
  checked: boolean;
  /** When a writing that has had no answer yet began, or null. After a refresh the page asks whether that story was saved before it writes. */
  startedAt: number | null;
  error: string | null;
  /** They asked for this one to be written again. */
  again: boolean;
};

export type Run = { items: RunItem[]; viewing: string | null; beganAt: number };

export type RunAction =
  | { type: "begin"; key: string; now: number }
  | { type: "wrote"; key: string; storyId: string }
  /** Found saved from before a refresh: taken up, not written again. */
  | { type: "adopt"; key: string; storyId: string }
  /** `answered`: the server said no, so nothing was saved. Otherwise the line dropped, and it may have been. */
  | { type: "failed"; key: string; message: string; answered?: boolean }
  /** The free stories ran out on this one: it and everyone waiting are kept. */
  | { type: "over"; key: string }
  /** The plan changed, or a new month: this many more, or null for no limit. */
  | { type: "allow"; allowance: number | null }
  | { type: "retry"; key: string }
  | { type: "again"; key: string }
  | { type: "check"; key: string }
  | { type: "view"; key: string }
  /** Every story read: the last screen. */
  | { type: "finish" };

/** The run for these children, in this order. With 2 free stories left, the first two are written and the rest kept. Pure. */
export function startRun(children: Array<{ key: string; name: string; childId: string | null; note: string }>, allowance: number | null, now: number): Run {
  return {
    beganAt: now,
    viewing: children[0]?.key ?? null,
    items: children.map((child, index) => ({
      ...child, status: allowance !== null && index >= allowance ? "kept" : "waiting", storyId: null, checked: false, startedAt: null, error: null, again: false,
    })),
  };
}

export const isWriting = (run: Run) => run.items.some((item) => item.status === "writing");
export const itemOf = (run: Run, key: string | null) => run.items.find((item) => item.key === key) ?? null;

/** Who is written next, or nobody: never while one is being written. One they asked for again comes first, then the child on the screen. Pure. */
export function nextToWrite(run: Run): string | null {
  if (isWriting(run)) return null;
  const waiting = run.items.filter((item) => item.status === "waiting");
  return (waiting.find((item) => item.again) ?? waiting.find((item) => item.key === run.viewing) ?? waiting[0])?.key ?? null;
}

/** The next child still to check after this one, round to the start; null when this is the last. Pure. */
export function nextToCheck(run: Run, from: string | null): string | null {
  const at = run.items.findIndex((item) => item.key === from);
  const order = [...run.items.slice(at + 1), ...run.items.slice(0, Math.max(at, 0))];
  return order.find((item) => !item.checked)?.key ?? null;
}

/** Every story written and checked. Pure. */
export const runDone = (run: Run) => run.items.length > 0 && run.items.every((item) => item.checked && item.status === "written");

const change = (run: Run, key: string, with_: (item: RunItem) => RunItem): Run => ({ ...run, items: run.items.map((item) => (item.key === key ? with_(item) : item)) });

/** Asked for again with no free stories left: said, not passed over in silence. */
const NOT_AGAIN = "You've used this month's free stories, so this one was not written again. The story you had is still here.";

export function runReducer(run: Run, action: RunAction): Run {
  switch (action.type) {
    case "begin":
      if (isWriting(run)) return run;
      return change(run, action.key, (item) => (item.status === "waiting" ? { ...item, status: "writing", startedAt: action.now, error: null } : item));
    case "wrote":
      return change(run, action.key, (item) => (item.status === "writing" ? { ...item, status: "written", storyId: action.storyId, checked: false, error: null, again: false, startedAt: null } : item));
    case "adopt":
      return change(run, action.key, (item) => (item.status === "written" ? item : { ...item, status: "written", storyId: action.storyId, checked: false, error: null, again: false, startedAt: null }));
    case "failed":
      // Asked for again and it failed: the story they had is still theirs.
      return change(run, action.key, (item) => (item.status !== "writing" ? item : { ...item, status: item.storyId ? "written" : "failed", error: action.message, again: false, startedAt: action.answered ? null : item.startedAt }));
    case "over":
      return {
        ...run,
        items: run.items.map((item) => {
          const refused = item.key === action.key && item.status === "writing";
          if (!refused && item.status !== "waiting") return item;
          return item.storyId ? { ...item, status: "written", again: false, startedAt: null, error: refused ? NOT_AGAIN : item.error } : { ...item, status: "kept", startedAt: null };
        }),
      };
    case "allow": {
      let left = action.allowance ?? Infinity;
      return { ...run, items: run.items.map((item) => (item.status === "kept" && left-- > 0 ? { ...item, status: "waiting" } : item)) };
    }
    case "retry":
      return change(run, action.key, (item) => (item.status === "failed" ? { ...item, status: "waiting", error: null } : item));
    case "again":
      return change(run, action.key, (item) => (item.status === "written" ? { ...item, status: "waiting", again: true, checked: false, error: null } : item));
    case "check":
      return change(run, action.key, (item) => (item.status === "written" ? { ...item, checked: true } : item));
    case "view":
      return run.items.some((item) => item.key === action.key) ? { ...run, viewing: action.key } : run;
    case "finish":
      return { ...run, viewing: null };
  }
}
