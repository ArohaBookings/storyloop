/**
 * The Whole room tab on the writer (22 December 2026, WHOLE_ROOM_ON): how it is
 * reached, what it shows before anything is typed, and which tab this device
 * used last. No word lists and no storage beyond one short word. Safe to import
 * in the browser.
 */

/**
 * /generate?room=all is the tab, from the side menu. ?room=group is the old group
 * page and Room mode sending people here; ?room=visit is the home visit's way in.
 * ?room=1 is Room mode's words for one child, as before, and is not this tab.
 */
export function roomFromLink(param: string | null): "tab" | "group" | "visit" | null {
  return param === "all" ? "tab" : param === "group" || param === "visit" ? param : null;
}

/** The most children one go can hold: a whole class. The splitter takes eight a call, so more is several calls (lib/room-sort.ts). */
export const ROOM_MAX_CHILDREN = 24;

/** Like the writer's other placeholders: plainly an example. */
export const ROOM_PLACEHOLDER = "Example only - replace this with your real notes:\nMon: Ruby and Theo built a bridge. It fell in the middle. Theo said \"it needs a leg!\"\nWed: Isla lined the jugs up from smallest to biggest and counted them out loud.";

/** "Try an example" on the Whole room tab: a made-up, messy week. Said to be made up wherever it shows. */
export const ROOM_EXAMPLE = [
  "Mon - wet, so inside all morning",
  "Ruby and Theo built a bridge out of the big blocks. It fell in the middle. Theo said \"it needs a leg!\" and Ruby found a long one. They drove every car over it.",
  "",
  "Wed - water trough",
  "Isla lined the jugs up from smallest to biggest and counted them out loud to me. Theo tipped his down the pipe and ran to the other end. \"It beat me!\"",
  "",
  "Fri",
  "Ruby sat with a new boy at morning tea and showed him where the cups go. Isla wrote her name on her painting, the s back to front.",
].join("\n");

const TAB_KEY = "storyloop-generate-tab";

export function rememberTab(tab: "story" | "room") {
  try {
    window.localStorage.setItem(TAB_KEY, tab);
  } catch {
    /* it simply opens on One story */
  }
}

export function rememberedTab(): "story" | "room" {
  try {
    return window.localStorage.getItem(TAB_KEY) === "room" ? "room" : "story";
  } catch {
    return "story";
  }
}

/** Links that are about one story open on One story, whatever this device used last. */
export function linkIsForOneStory(params: { get: (name: string) => string | null }): boolean {
  return ["from", "capture", "child", "welcome", "carry", "upgraded", "checkout"].some((name) => params.get(name) !== null) || params.get("room") === "1";
}

/**
 * The educator's own words, when they came after the made-up single note that a
 * new account finds in the box (typed on the end of it, or added by a voice
 * memo): its child is never offered as one of theirs. The box is not changed.
 */
export function withoutExample(note: string, example: string): string {
  return note.trim() !== example.trim() && note.includes(example) ? note.replace(example, "").trim() : note;
}
