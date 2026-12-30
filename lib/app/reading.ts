/**
 * Reading the database for the app: a read that failed is an error, never an
 * empty list (29 December 2026). The Supabase client hands a failure back
 * beside the data, and it is easy to drop: an educator would then be told they
 * have no stories. These throw instead, and lib/app/run.ts answers "failed".
 */
type Read = PromiseLike<{ data: unknown; error: { message: string; code?: string } | null; count?: number | null }>;

class ReadFailed extends Error {}

async function read(query: Read) {
  const { data, error, count } = await query;
  if (error) throw new ReadFailed(`${error.code ?? "read"}: ${error.message}`);
  return { data, count };
}

export async function rows<T>(query: Read): Promise<T[]> {
  return ((await read(query)).data ?? []) as T[];
}

/** One row, or null when it is not there. For a query that ends in maybeSingle(). */
export async function row<T>(query: Read): Promise<T | null> {
  return ((await read(query)).data ?? null) as T | null;
}

/** For a query made with { count: "exact" }. */
export async function howMany(query: Read): Promise<number> {
  const { count } = await read(query);
  if (typeof count !== "number") throw new ReadFailed("no count came back");
  return count;
}

export async function rowsAndCount<T>(query: Read): Promise<{ rows: T[]; count: number }> {
  const { data, count } = await read(query);
  if (typeof count !== "number") throw new ReadFailed("no count came back");
  return { rows: (data ?? []) as T[], count };
}

// ---- What is inside a row. A saved story can be years old, so any part of it can be missing. ----

export type Loose = Record<string, unknown>;
export const asRecord = (value: unknown): Loose => (value && typeof value === "object" && !Array.isArray(value) ? (value as Loose) : {});
/** Words, or null when there are none. */
export const asText = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);
export const asList = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : []);
/** No longer than this, and never cut through the middle of an emoji: the database refuses half a character, and the whole row with it. */
export const cut = (text: string, max: number): string => text.slice(0, max).replace(/[\ud800-\udbff]$/, "");
/**
 * An age as the educator gave it. With none in the note the writer gives back the words of its own question: "Not provided" stands on
 * 131 of the 492 stories there were on 30 December 2026. That is no age. Neither is how it was worked out.
 */
export const asAge = (value: unknown): string | null => {
  const age = asText(value)?.replace(/,? \(?based on\b.*$/i, "") || null;
  return age && (/\d/.test(age) || !/\bnot (?:stated|provided|given|known|specified)\b|^unknown$|inferred age/i.test(age)) ? age : null;
};
