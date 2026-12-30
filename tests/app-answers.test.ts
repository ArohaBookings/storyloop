import assert from "node:assert/strict";
import test from "node:test";
import { accountOff, answer, failed, locked, notFound, signedOut } from "../lib/app/answers";

test("every answer to the app is private and never kept", async () => {
  for (const response of [answer({ ok: true }), signedOut(), accountOff(), notFound("story"), failed()]) {
    assert.equal(response.headers.get("cache-control"), "private, no-store");
  }
});

test("every refusal has a sentence for the person and a word for the app", async () => {
  const cases: Array<[Response, number, string]> = [
    [signedOut(), 401, "signed_out"],
    [accountOff(), 403, "account_off"],
    [notFound("story"), 404, "not_found"],
    [failed(), 500, "failed"],
  ];
  for (const [response, status, code] of cases) {
    const body = await response.json();
    assert.equal(response.status, status);
    assert.equal(body.code, code);
    assert.match(body.error, /^[A-Z].+\.$/);
  }
});

test("every plan is sold in the app, so whatever is locked can be opened there", async () => {
  const words = { title: "Title", body: "Body." };
  const own = await locked("learningThreads", "Learning threads are on the Educator plan.", words).json();
  assert.equal(own.requiredPlan, "educator");
  assert.equal(own.planName, "Educator");
  assert.equal(own.inApp, true);
  const centre = await locked("relieverBrief", "The reliever brief is part of a centre plan.", words).json();
  assert.equal(centre.requiredPlan, "centre_starter");
  assert.equal(centre.inApp, true);
});
