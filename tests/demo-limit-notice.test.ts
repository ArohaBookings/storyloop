import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/**
 * 15 Dec 2026: the public demo's "free try used" notice opens under the button.
 * On a phone that can be behind the keyboard, and four visitors tapped the
 * button 13 times between them. Both ways of reaching the limit now go through
 * one function that closes the keyboard and brings the notice into view.
 */
const demo = readFileSync("components/landing/StoryDemo.tsx", "utf8");

test("both limits (this device's one try, and the server's 429) show the notice the same way", () => {
  assert.match(demo, /if \(usage >= 1\) \{\s*showLimit\(\);\s*return;\s*\}/);
  assert.match(demo, /if \(res\.status === 429\) \{\s*showLimit\(\);\s*return;\s*\}/);
  assert.equal(demo.match(/setLimitHit\(true\)/g)?.length, 1, "set in one place only");
});

test("showing the limit still records both events, once", () => {
  const body = demo.slice(demo.indexOf("const showLimit = () => {"), demo.indexOf("const playExample = async () => {"));
  assert.match(body, /track\("demo_limit"\);/);
  assert.match(body, /trackEvent\("wall_shown", \{ wall: "demo" \}\);/);
  assert.equal(demo.match(/track\("demo_limit"\)/g)?.length, 1);
});

test("the keyboard is closed and the notice is brought into view, without taking focus off a button", () => {
  const body = demo.slice(demo.indexOf("const showLimit = () => {"), demo.indexOf("const playExample = async () => {"));
  assert.match(body, /active instanceof HTMLTextAreaElement \|\| active instanceof HTMLInputElement\) active\.blur\(\)/);
  assert.match(body, /limitNotice\.current\?\.scrollIntoView\(\{ behavior: reduce \? "auto" : "smooth", block: "nearest" \}\)/);
  assert.match(body, /prefers-reduced-motion: reduce/, "no glide for someone who asked for less motion");
  assert.match(demo, /<div ref=\{limitNotice\} role="status"[^>]*data-testid="demo-limit">/);
});
