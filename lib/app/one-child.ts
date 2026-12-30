import { fold } from "@/lib/child-names";
import { isFirstName, looksLikeAName } from "@/lib/whole-room";
import { COMMON_CAPITALS, GROWN_UP_TITLES, NEVER_NAMES } from "@/lib/whole-room-words";

/** Said of several children. */
const SEVERAL = new Set("and our all everyone everybody group groups class room team children kids tamariki babies toddlers preschoolers friends".split(" "));

/**
 * One child's name, as somebody put it on a story, for the app (30 December 2026). Not "Mia and Tama", "The group", "Room 3"
 * or "Tues". looksLikeAName (lib/whole-room.ts) was made for reading a note, where a word in doubt is left alone: it takes
 * Syed, Waleed, Winifred and Xing for verbs by how they end, and Lola for a grandmother. Those children were in nobody's
 * list and nobody's year, and could not be given a family.
 *
 * `told`: they were asked, and said it is a child. Then Rain is one too, and only a pair, a group and a number are none. Pure.
 */
export function isOneChild(text: string, { told = false } = {}): boolean {
  const name = text.replace(/\s+/g, " ").trim();
  const parts = fold(name).split(" ");
  if (name.length < 2 || name.length > 80 || /[\d,&+/()]/.test(name) || !/^['’ʻ]?\p{L}/u.test(name)) return false;
  if (parts.some((word) => SEVERAL.has(word)) || (parts[0] === "the" && parts.length > 1)) return false;
  if (told || looksLikeAName(name)) return true;
  return parts.length <= 3 && (isFirstName(parts[0]) || ![COMMON_CAPITALS, NEVER_NAMES, GROWN_UP_TITLES].some((words) => words.has(parts[0])));
}
