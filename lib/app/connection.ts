/**
 * The connection a request came from, for counting tries by somebody who is not
 * signed in. One home, centre or server gets a whole street of IPv6 addresses (the
 * first half of the number is theirs), so that half is what counts.
 */
export function connection(request: Pick<Request, "headers">): string {
  const from = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
  if (!from.includes(":") || from.toLowerCase().startsWith("::ffff:")) return from.toLowerCase();
  const [head, tail] = from.toLowerCase().split("::");
  const start = head ? head.split(":") : [];
  const missing = tail === undefined ? 0 : 8 - start.length - (tail ? tail.split(":").length : 0);
  return [...start, ...Array<string>(Math.max(missing, 0)).fill("0")].slice(0, 4).map((part) => part.replace(/^0+(?=.)/, "")).join(":");
}
