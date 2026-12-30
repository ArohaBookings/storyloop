import test from "node:test";
import assert from "node:assert/strict";
import { mayJoinByTick, verifiedEmailOf } from "../lib/leader-join";
import { recipientHash } from "../lib/leader-email";
import { leaderTeamLine } from "../lib/story-check";

// MERGE2 2b: the tick adds her with no invitation only for the verified address her leader email went to.
const sent = [recipientHash("jo@kowhai.nz")];
const google = (email: string) => ({ email, identities: [{ provider: "google", identity_data: { email } }], app_metadata: { signup_method: "google" } });

test("a verified address is a Google identity on the same address, or a link signup; never a password signup", () => {
  assert.equal(verifiedEmailOf(google("Jo@Kowhai.NZ")), "jo@kowhai.nz");
  assert.equal(verifiedEmailOf({ email: "jo@kowhai.nz", identities: [{ provider: "email", identity_data: { email: "jo@kowhai.nz" } }], app_metadata: { signup_method: "email" } }), null);
  assert.equal(verifiedEmailOf({ email: "jo@kowhai.nz", identities: [{ provider: "google", identity_data: { email: "other@gmail.com" } }] }), null, "a Google identity on another address proves nothing");
  assert.equal(verifiedEmailOf({ email: "jo@kowhai.nz", app_metadata: { signup_method: "link" } }), "jo@kowhai.nz");
  assert.equal(verifiedEmailOf({ email: "jo@kowhai.nz", app_metadata: {} }), null);
  assert.equal(verifiedEmailOf(null), null);
  // A code from the inbox, typed in the app (lib/auth/prove-address.ts). It counts for that address and for no other.
  const mark = { storyloop_address_proved_at: "2026-12-30T01:00:00Z", storyloop_proved_address: "jo@kowhai.nz" };
  assert.equal(verifiedEmailOf({ email: "jo@kowhai.nz", app_metadata: { signup_method: "email", ...mark } }), "jo@kowhai.nz", "they have read a letter sent there");
  assert.equal(verifiedEmailOf({ email: "other@kowhai.nz", app_metadata: { signup_method: "email", ...mark } }), null, "the account has another address since");
  assert.equal(verifiedEmailOf({ email: "jo@kowhai.nz", app_metadata: { storyloop_proved_address: "jo@kowhai.nz" } }), null, "an address with no date is no proof");
  assert.equal(verifiedEmailOf({ email: "" , identities: [{ provider: "google", identity_data: { email: "" } }] }), null);
});

test("an Apple address counts when it is the account's own and not a hidden one", () => {
  const apple = (email: string, own = email, claims = {}) => ({ email, identities: [{ provider: "apple", identity_data: { email: own, custom_claims: claims } }] });
  assert.equal(verifiedEmailOf(apple("Jo@Kowhai.NZ")), "jo@kowhai.nz");
  assert.equal(verifiedEmailOf(apple("jo@kowhai.nz", "x7@privaterelay.appleid.com")), null, "a hidden Apple ID on an account proves nothing about its address");
  assert.equal(verifiedEmailOf(apple("x7@privaterelay.appleid.com")), null, "and nobody is invited at a hidden address");
  const unsure = { email: "jo@kowhai.nz", identities: [{ provider: "google", identity_data: { email: "jo@kowhai.nz", email_verified: false } }] };
  assert.equal(verifiedEmailOf(unsure), null, "Google says itself that it has not checked this one");
  assert.equal(verifiedEmailOf(apple("x7@private.icloud.com", "x7@private.icloud.com", { is_private_email: "true" })), null);
});

test("joining by the tick needs her tick, an email that went, and the same verified address", () => {
  assert.equal(mayJoinByTick({ consent: true, sentHashes: sent, verifiedEmail: "jo@kowhai.nz" }), true);
  assert.equal(mayJoinByTick({ consent: true, sentHashes: sent, verifiedEmail: verifiedEmailOf(google("JO@kowhai.nz")) }), true, "case does not matter");
  assert.equal(mayJoinByTick({ consent: false, sentHashes: sent, verifiedEmail: "jo@kowhai.nz" }), false, "no tick");
  assert.equal(mayJoinByTick({ consent: true, sentHashes: [], verifiedEmail: "jo@kowhai.nz" }), false, "a link she copied herself: no email went");
  assert.equal(mayJoinByTick({ consent: true, sentHashes: sent, verifiedEmail: "someone@else.nz" }), false, "another address");
  assert.equal(mayJoinByTick({ consent: true, sentHashes: sent, verifiedEmail: null }), false, "the right address on a password signup nobody proved");
});

test("the leader's page promises only what the rule does", () => {
  const emailed = leaderTeamLine("Sam", { joinConsent: true, sentByStoryLoop: true });
  assert.match(emailed, /Sign up with Google on the address this was sent to/);
  assert.match(emailed, /one tap/);
  assert.ok(!/already in your team/.test(emailed));
  for (const view of [{ joinConsent: true, sentByStoryLoop: false }, { joinConsent: false, sentByStoryLoop: true }, { joinConsent: false, sentByStoryLoop: false }]) {
    assert.equal(leaderTeamLine("Sam", view), "Sam is one tap away once you start.");
  }
  assert.ok(!/—/.test(emailed));
});
