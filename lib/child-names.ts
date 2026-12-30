/**
 * Small helpers for children's names (22 December 2026), with none of the word
 * lists behind them, so any page can use them. Finding the names in a note is
 * lib/whole-room.ts. Pure.
 */
export const APOSTROPHES = /[‘’ʻʼ`´]/g;

/** For comparing names: lower case, no macrons, one kind of apostrophe. */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").replace(APOSTROPHES, "'").toLowerCase().trim();
}

/** Two spellings of one name: "Māia" and "maia", "Fa’afetai" and "Fa'afetai". */
export function sameName(a: string, b: string): boolean {
  return fold(a).replace(/\s+/g, " ") === fold(b).replace(/\s+/g, " ");
}

/** The name an educator would say: "Mia" for Mia Tamihana, "Te Ao" for Te Ao Rangi. */
export function spokenName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length > 1 && /^(te|nga)$/.test(fold(parts[0]))) return parts.slice(0, 2).join(" ");
  return parts[0] ?? "";
}

/**
 * The one child a name means: that exact name, else the only child whose first
 * name it is ("Mia T" also finds Mia Tamihana). When two children share it,
 * nobody: a story must never be saved under the other one. Pure.
 */
export function onlyChildNamed<T extends { name: string }>(children: T[], name: string): T | undefined {
  const one = (found: T[]) => (found.length === 1 ? found[0] : undefined);
  const exact = children.filter((child) => sameName(child.name, name));
  if (exact.length) return one(exact);
  return one(children.filter((child) => sameName(spokenName(child.name), name) || (name.trim().includes(" ") && fold(child.name).startsWith(fold(name)))));
}

/** "Mia, Tama and Zoe"; with a limit, "Mia, Tama, Zoe, Ari, Noah and 7 more". */
export function nameList(names: string[], limit = 99): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length > limit + 1) return `${names.slice(0, limit).join(", ")} and ${names.length - limit} more`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
