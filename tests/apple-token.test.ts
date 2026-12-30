import assert from "node:assert/strict";
import test from "node:test";
import { SignJWT, exportPKCS8, generateKeyPair, jwtVerify } from "jose";
import { revokeAppleSignIn } from "../lib/auth/apple-token";
import { MemorySupabase } from "./fixtures/memory-supabase";

/**
 * Taking StoryLoop off the person's Apple ID when their account is deleted (29 Dec 2026). The key is made here, on
 * the spot; Apple is stood in for, and checks our signature as it would.
 */
const APPLE_ID = "001234.aa11bb22cc33.0101";

async function apple({ sub = APPLE_ID, swap = 200, revoke = 200, tokens = {} as Record<string, unknown> } = {}) {
  const { publicKey, privateKey } = await generateKeyPair("ES256", { extractable: true });
  const pem = await exportPKCS8(privateKey);
  process.env.APPLE_TEAM_ID = "TEAM123456";
  process.env.APPLE_SIGNIN_KEY_ID = "KEY1234567";
  // As it is usually pasted into Vercel: on one line, with \n written out.
  process.env.APPLE_SIGNIN_PRIVATE_KEY = pem.trim().replace(/\n/g, "\\n");
  const idToken = await new SignJWT({ sub }).setProtectedHeader({ alg: "ES256" }).sign(privateKey);
  const asked: Array<Record<string, string>> = [];
  new MemorySupabase().elsewhere = async (url, body) => {
    if (url.hostname !== "appleid.apple.com") return null;
    const form = Object.fromEntries(new URLSearchParams(body));
    const { payload, protectedHeader } = await jwtVerify(form.client_secret, publicKey, { issuer: "TEAM123456", audience: "https://appleid.apple.com", subject: "space.storyloop.app" });
    assert.equal(protectedHeader.kid, "KEY1234567");
    assert.ok(payload.exp! - payload.iat! <= 600, "a secret that is only good for a few minutes");
    asked.push({ path: url.pathname, client: form.client_id, ...form, client_secret: "checked" });
    if (url.pathname === "/auth/token") return Response.json(swap === 200 ? { access_token: "a1", refresh_token: "r1", id_token: idToken, ...tokens } : { error: "invalid_grant" }, { status: swap });
    if (url.pathname === "/auth/revoke") return new Response(null, { status: revoke });
    return null;
  };
  return asked;
}

test("the code is swapped for a token, and the token is given back", async () => {
  const asked = await apple();
  assert.equal(await revokeAppleSignIn("c0de", APPLE_ID), true);
  assert.deepEqual(asked.map(({ path, client, grant_type, code, token, token_type_hint }) => ({ path, client, grant_type, code, token, token_type_hint })), [
    { path: "/auth/token", client: "space.storyloop.app", grant_type: "authorization_code", code: "c0de", token: undefined, token_type_hint: undefined },
    { path: "/auth/revoke", client: "space.storyloop.app", grant_type: undefined, code: undefined, token: "r1", token_type_hint: "refresh_token" },
  ]);
});

test("somebody else's Apple ID on the same phone is left alone", async () => {
  const asked = await apple({ sub: "009999.other" });
  assert.equal(await revokeAppleSignIn("c0de", APPLE_ID), false);
  assert.deepEqual(asked.map(({ path }) => path), ["/auth/token"]);
});

test("a code Apple will not take, or a token it will not take back, is a no and not a crash", async () => {
  await apple({ swap: 400 });
  assert.equal(await revokeAppleSignIn("old", APPLE_ID), false);
  await apple({ revoke: 400 });
  assert.equal(await revokeAppleSignIn("c0de", APPLE_ID), false);
  await apple({ tokens: { id_token: "not a token" } });
  assert.equal(await revokeAppleSignIn("c0de", APPLE_ID), false);
});

test("before the key is in place, Apple is not asked at all", async () => {
  const asked = await apple();
  delete process.env.APPLE_SIGNIN_PRIVATE_KEY;
  assert.equal(await revokeAppleSignIn("c0de", APPLE_ID), false);
  assert.deepEqual(asked, []);
});
