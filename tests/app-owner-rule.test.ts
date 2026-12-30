import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";

/**
 * The rule that keeps "mine" mine (29 December 2026): a centre's leader can
 * read the team's rows, and the server's own key can read everyone's, so every
 * query the app's routes make says whose rows it wants. The tests of each route
 * show what happens when one does not; this reads the code, for the next one.
 */
const files = (dir: string): string[] => readdirSync(dir).flatMap((name) => { const full = path.join(dir, name); return statSync(full).isDirectory() ? files(full) : /\.ts$/.test(name) ? [full] : []; });
/** The routes about writing and stories, and what they are made of. The account and payment routes have tests of their own. */
const ROUTES = ["centre/members", "children", "emails", "evidence", "first-story", "library", "moments", "note", "pickup", "planning", "practice", "radar", "reliever", "room", "statement", "stories", "threads", "used", "value", "write", "year"].flatMap((name) => files(path.join("app", "api", "app", name)));
const OURS = [...ROUTES, ..."allowance centre-members child children emails find first-gate first-statement first-story first-text first-words for-leaders from-writer keep library moments move note over-time radar reading room run service-day statement stories story-delete story-page story-rows story-view the-day tools used write".split(" ").map((name) => path.join("lib", "app", `${name}.ts`))];

/** Each query, from `.from("table")` to the end of its chain. */
function queries(source: string) {
  return [...source.matchAll(/\.from\("(\w+)"\)/g)].map((match) => {
    let depth = 0;
    let end = match.index + match[0].length;
    for (; end < source.length; end += 1) {
      if (source[end] === "(") depth += 1;
      if (source[end] === ")") { depth -= 1; if (depth < 0) break; }
      if (depth === 0 && /[;,?]/.test(source[end])) break;
    }
    return { table: match[1], text: source.slice(match.index, end) };
  });
}

/** Read by its own id, or by the centre they own, which came from a row that was already theirs. */
const BY_ID: Record<string, RegExp> = { centre_members: /\.eq\("centre_id", owner\.centre_id\)/, profiles: /\.eq\("id", (user\.id|review\.reviewer_id)\)/, centres: /\.eq\("id", review\.centre_id\)/,
  // By the address they sign in with, which is how the website's senders look it up.
  email_unsubscribes: /\.eq\("email", (now\.)?address\)/,
  // Only ever adds to what is counted: never reads it, and never changes a row that is there.
  page_events: /\.upsert\(kept, \{ onConflict: "id", ignoreDuplicates: true \}\)$/ };

test("every query the app's routes make says whose rows it wants", () => {
  let seen = 0;
  for (const file of OURS) for (const { table, text } of queries(readFileSync(file, "utf8"))) {
    seen += 1;
    const owned = /\.(eq|in)\("(user_id|author_id)", (user\.id|person\.user\.id|scope\.authorIds|scope\.viewerId \?\? scope\.authorIds\[0\])\)/.test(text) || /\.eq\("centre_id", team\.centre\.id\)/.test(text) || /\.(insert|upsert)\(\{?\s*(id, )?(user_id: user\.id|columnsOf\(\w+, user\.id\))/.test(text) || /\.insert\(\{ \.\.\.columnsOf\(\w+, user\.id\)/.test(text) || BY_ID[table]?.test(text);
    assert.ok(owned, `${file}: ${text.slice(0, 200)}`);
  }
  assert.ok(seen > 40, `${seen} queries read`);
});

test("no route of the app's names another company's product, a model, or a way to pay outside the shop", () => {
  for (const file of OURS) {
    const source = readFileSync(file, "utf8");
    assert.doesNotMatch(source, /storypark|\beduca\b|kinderloop|brightwheel|xplor|playground hq/i, file);
    assert.doesNotMatch(source, /gpt-|claude-|audio\.transcriptions/i, file);
    // Only what an educator reads: the words in quotes.
    for (const [words] of source.matchAll(/"[^"\n]{12,}"/g)) assert.doesNotMatch(words, /[–—]|\bupgrade (?:on|at)\b|\$\d/, `${file}: ${words}`);
  }
});

test("every route of the app's is private: it comes in by the one guard, or says plainly that it needs no account", () => {
  assert.ok(ROUTES.length >= 25, String(ROUTES.length));
  for (const file of ROUTES) assert.match(readFileSync(file, "utf8"), /\brun(Tool)?\(|\brunOpen\(/, file);
  assert.deepEqual(ROUTES.filter((file) => /\brunOpen\(/.test(readFileSync(file, "utf8"))).map((file) => path.dirname(file).replace("app/api/app/", "")).sort(), ["first-story", "first-story/photo", "first-story/statement", "first-story/voice", "note/read", "used"], "and only these six");
});
