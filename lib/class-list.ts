/**
 * "Paste your class list" (23 December 2026, WHOS_NEXT_ON). An educator pastes
 * a roll in whatever shape they have it: one a line, commas, a table with
 * birthdays in it, surnames first. Only first names come out. Surnames, ages,
 * dates and everything else are dropped here, in the browser, before anything
 * is sent: we do not need them, so we do not have them. Two children with one
 * first name keep a letter ("Mia T" and "Mia R"). They see the names and can
 * take any off before saving. Pure.
 */
import { fold, spokenName } from "@/lib/child-names";
import { isFirstName, looksLikeAName } from "@/lib/whole-room";

export const CLASS_LIST_MAX = 60;

const HEADER = /^(?:first|last|full|given|family|preferred|child'?s?|children'?s?|student'?s?)?\s*(?:names?|surname|forename|age|ages|dob|d\.o\.b|date of birth|birthday|born|room|group|class|gender|sex|m\/f|boy|girl|male|female|start(?:ed)?|days?|notes?|allerg(?:y|ies)|parents?|email|phone|mon|tues?|wed|thurs?|fri|full ?time|part ?time)$/i;

/** One cell with the numbers, dates, addresses and marks taken out. "" when nothing that could be a name is left. */
function clean(cell: string): string {
  const text = cell
    .normalize("NFC")
    .replace(/\S+@\S+/g, " ")
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .replace(/\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:\s+\d{2,4})?\b/gi, " ")
    .replace(/\d+(?:[./-]\d+)*\s*(?:yrs?|years?|yo|y\/o|mths?|months?|m|y)?(?:\s*old)?\b/gi, " ")
    .replace(/[^\p{L}\p{M}'’ʻʼ`\s-]/gu, " ")
    .replace(/(^|\s)[-–—'’]+(?=\s|$)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return HEADER.test(text) ? "" : text;
}

const titled = (name: string) => name.split(/([ -])/).map((part) => (part.length > 1 && (part === part.toUpperCase() || part === part.toLowerCase()) ? part[0].toUpperCase() + part.slice(1).toLowerCase() : part.length === 1 ? part.toUpperCase() : part)).join("");

type Full = { first: string; surname: string };

function person(text: string): Full | null {
  const name = titled(text);
  const first = spokenName(name);
  if (!first || first.length < 2 || !looksLikeAName(first)) return null;
  const rest = name.slice(first.length).trim().split(/\s+/).filter(Boolean);
  return { first, surname: rest[rest.length - 1] ?? "" };
}

export function readClassList(pasted: string): string[] {
  const rows = pasted.replace(/\r\n?/g, "\n").split("\n").map((row) => row.replace(/^\s*(?:[-*•·]|\d+\s*[.):-])\s*/, "").trim()).filter(Boolean);
  const tabs = rows.some((row) => row.includes("\t"));
  const cells = rows.map((row) => row.split(tabs ? /\t/ : /[,;|/]|\s+(?:and|&)\s+/i).map(clean));
  const wide = cells.filter((row) => row.length >= 2);
  // A person a row, with other things beside them: a table, "Tamihana, Mia", or a name and a birthday. Then only one
  // column is first names, the one with the most names we know. Otherwise a cell is a person: "Mia, Tama, Zoe".
  const hits = (at: number) => wide.filter((row) => isFirstName((row[at] ?? "").split(" ")[0])).length;
  const columns = Math.max(0, ...wide.map((row) => row.length));
  const best = Array.from({ length: columns }, (_, at) => at).reduce((so, at) => (hits(at) > hits(so) ? at : so), 0);
  const manyRows = wide.length >= 2 && wide.length >= rows.length * 0.6;
  const records = tabs || (manyRows && (wide.filter((row) => row.includes("")).length > wide.length / 2 || (best > 0 && hits(best) > wide.length / 2 && hits(0) < hits(best) / 2)));
  const people: Array<Full | null> = [];
  for (const row of cells) {
    if (records && row.length >= 2) {
      const one = person(row[best] ?? "");
      const beside = row[best === 0 ? 1 : best - 1] ?? "";
      people.push(one && { ...one, surname: one.surname || titled(beside) });
      continue;
    }
    for (const cell of row.filter(Boolean)) {
      const words = cell.split(" ");
      // "mia tama zoe ari", all on one line with nothing between them.
      if (words.length >= 4 && words.filter(isFirstName).length > words.length / 2) people.push(...words.map(person));
      else people.push(person(cell));
    }
  }
  const list = people.filter((one): one is Full => one !== null);
  const names: string[] = [];
  for (const one of list) {
    const twins = list.filter((other) => fold(other.first) === fold(one.first) && fold(other.surname) !== fold(one.surname));
    const name = twins.length && one.surname ? `${one.first} ${one.surname[0].toUpperCase()}` : one.first;
    if (!names.some((other) => fold(other) === fold(name))) names.push(name);
  }
  return names;
}
