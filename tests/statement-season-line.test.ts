import assert from "node:assert/strict";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import StatementSeasonLine, { STATEMENT_SEASON_LINE, statementSeasonOn } from "../components/marketing/StatementSeasonLine";

(globalThis as unknown as { React: typeof React }).React = React;

// 3 Dec 2026: the season hand-off on /eylf-learning-outcomes and its outcome pages.
test("the statement season line renders 1 November to 20 December in Sydney time, and not outside it", () => {
  const html = (iso: string) => renderToStaticMarkup(React.createElement(StatementSeasonLine, { now: new Date(iso) }));
  const inside = html("2026-12-02T10:00:00+11:00");
  assert.ok(inside.includes(STATEMENT_SEASON_LINE.replace(/'/g, "&#x27;")));
  for (const href of ["/transition-to-school-statement", "/tlds-examples", "/nsw-transition-to-school-statement", "/qld-kindergarten-transition-statement", "/end-of-year-learning-summary"]) {
    assert.ok(inside.includes(`href="${href}"`), href);
  }
  assert.ok(inside.includes('data-track="eylf_statement_season"'));
  assert.ok(!/—/.test(STATEMENT_SEASON_LINE), "no em dash");
  assert.equal(html("2026-12-21T09:00:00+11:00"), "", "gone after 20 December");
  assert.equal(html("2026-10-31T12:00:00+11:00"), "", "not before 1 November");
  assert.equal(statementSeasonOn(new Date("2026-11-01T00:30:00+11:00")), true, "from the first of November in Sydney");
  assert.equal(statementSeasonOn(new Date("2026-12-20T23:30:00+11:00")), true, "to the end of 20 December in Sydney");
});
