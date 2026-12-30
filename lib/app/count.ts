/**
 * How many rows a question finds, for answers that must be right: a count that
 * failed is an error and never nought. A table that a migration has not made yet
 * holds nothing (a HEAD request to one comes back empty, without an error).
 */
export async function counted(asked: PromiseLike<{ count: number | null; error: { message: string } | null }>): Promise<number> {
  const { count, error } = await asked;
  if (error) throw new Error(`A count failed: ${error.message || "no reason given"}`);
  return count ?? 0;
}
