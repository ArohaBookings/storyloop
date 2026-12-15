/**
 * The first lines of a saved story for a list (History, the dashboard's recent stories).
 * A story that fits is shown whole; a longer one is cut at `max` characters with one
 * ellipsis. Before 15 Dec 2026 both lists added "..." to every story, so a short one
 * ended "sunset...." and looked cut off (QA polish 3). Display only: the story is unchanged. Pure.
 */
export function storyPreview(text: string | null | undefined, max: number): string {
  const value = text ?? "";
  if (value.length <= max) return value;
  return `${value.slice(0, max).trimEnd()}…`;
}
