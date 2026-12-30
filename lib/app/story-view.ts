import { SECTION_HEADINGS } from "@/components/app/StoryText";
import { storyPreview } from "@/lib/story-preview";

/**
 * A story as the iPhone app draws it: its title, its headings and its
 * paragraphs, read line by line (29 December 2026).
 *
 * Line by line because the writer puts a heading right above its paragraph with
 * no empty line between. The website splits on empty lines, which finds 5 of
 * the 60 headings in our own published drafts; this finds all of them. Pure.
 */
export type StoryBlock = { kind: "title" | "heading" | "paragraph"; text: string };

/** Longer than this and a first line is not a title: they took the title out. */
const TITLE_MAX = 140;
const PREVIEW_MAX = 140;

export function storyBlocks(text: string): StoryBlock[] {
  const blocks: StoryBlock[] = [];
  let lines: string[] = [];
  const close = () => {
    if (lines.length) blocks.push({ kind: "paragraph", text: lines.join("\n") });
    lines = [];
  };
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) close();
    else if (SECTION_HEADINGS.has(line.toLowerCase())) { close(); blocks.push({ kind: "heading", text: line }); }
    else if (!blocks.length && !lines.length && line.length <= TITLE_MAX) blocks.push({ kind: "title", text: line });
    else lines.push(line);
  }
  close();
  return blocks;
}

/** The first line they can see, so an edited title is the title. Then the stored one, then the child's name. */
export function titleOf(story: { text: string; storedTitle: unknown; childName: string | null }): string {
  const [first] = storyBlocks(story.text);
  if (first?.kind === "title") return first.text;
  if (typeof story.storedTitle === "string" && story.storedTitle.trim()) return story.storedTitle.trim().slice(0, TITLE_MAX);
  return story.childName ? `${story.childName}'s learning story` : "A learning story";
}

/** When it happened: the day the educator chose, else when it was written. Pure. */
export const happenedAt = (chosen: unknown, written: string): string =>
  typeof chosen === "string" && /^\d{4}-\d\d-\d\dT/.test(chosen) && !Number.isNaN(Date.parse(chosen)) ? chosen : written;

/** The first lines of what happened, for a list. */
export const previewOf = (text: string): string =>
  storyPreview((storyBlocks(text).find((block) => block.kind === "paragraph")?.text ?? "").replace(/\s+/g, " "), PREVIEW_MAX);
