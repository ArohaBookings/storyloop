import assert from "node:assert/strict";
import { X509Certificate } from "node:crypto";
import test from "node:test";
import { SignJWT, generateKeyPair } from "jose";
import { APPLE_ROOT_CA_G3 } from "../lib/app/apple-root";
import { AppleUnsure, appleReader, liveAppleReader } from "../lib/app/apple-signed";
import { APP_ID, appleSigner, notice, purchase, reader, signer } from "./fixtures/apple";
import { MemorySupabase } from "./fixtures/memory-supabase";

/** Is it really Apple? (29 Dec 2026). Nothing opens a plan unless Apple signed it, for our app, in the real shop or the sandbox. */
const refused = (promise: Promise<unknown>) => assert.rejects(promise, (error) => !(error instanceof AppleUnsure));

test("what Apple signed is read, from the real shop and from the sandbox", async () => {
  assert.equal((await reader.transaction(await signer.sign(purchase()))).productId, "space.storyloop.app.educator.monthly");
  assert.equal((await reader.transaction(await signer.sign(purchase({ environment: "Sandbox" })))).environment, "Sandbox");
  assert.equal((await reader.notice(await notice("SUBSCRIBED", 1))).data?.status, 1);
  assert.equal((await reader.notice(await notice("SUBSCRIBED", 1, { sandbox: true }))).data?.environment, "Sandbox");
});

test("a purchase signed by nobody, by somebody else, or changed on the way is refused", async () => {
  const unsigned = `${Buffer.from('{"alg":"none"}').toString("base64url")}.${Buffer.from(JSON.stringify(purchase())).toString("base64url")}.`;
  const { privateKey } = await generateKeyPair("ES256");
  const ownKey = await new SignJWT(purchase()).setProtectedHeader({ alg: "ES256" }).sign(privateKey);
  const real = await signer.sign(purchase());
  const [head, , tail] = real.split(".");
  const changed = `${head}.${Buffer.from(JSON.stringify(purchase({ productId: "space.storyloop.app.pro.monthly" }))).toString("base64url")}.${tail}`;
  for (const [why, jws] of Object.entries({ unsigned, ownKey, changed, stranger: await appleSigner().sign(purchase()), empty: "", words: "not a purchase" })) await refused(reader.transaction(jws)).catch(() => assert.fail(`${why} was believed`));
});

test("a chain that ends in the right root but is not for the App Store is refused", async () => {
  const other = appleSigner({ marked: false });
  await refused(appleReader({ roots: [other.root], appId: APP_ID, online: false }).transaction(await other.sign(purchase())));
});

test("another app's purchase, another app's notice, and a purchase made in a test on a Mac are refused", async () => {
  await refused(reader.transaction(await signer.sign(purchase({ bundleId: "space.other.app" }))));
  for (const environment of ["Xcode", "LocalTesting"]) await refused(reader.transaction(await signer.sign(purchase({ environment }))));
  await refused(appleReader({ roots: [signer.root], appId: 1, online: false }).notice(await notice("SUBSCRIBED", 1)));
});

test("without our app's number a real purchase is not called false: we say we cannot tell", async () => {
  const early = appleReader({ roots: [signer.root], appId: null, online: false });
  await assert.rejects(early.transaction(await signer.sign(purchase())), AppleUnsure);
  await assert.rejects(early.notice(await notice("SUBSCRIBED", 1)), AppleUnsure);
  assert.ok(await early.transaction(await signer.sign(purchase({ environment: "Sandbox" }))), "the sandbox needs no number");
});

test("when Apple does not answer whether a certificate still holds, we cannot tell either", async () => {
  new MemorySupabase(); // Any address outside it throws, as a network that is down does.
  await assert.rejects(appleReader({ roots: [signer.root], appId: APP_ID, online: true }).transaction(await signer.sign(purchase())), AppleUnsure);
});

test("the live check trusts Apple's own root and nothing else, and always asks", async () => {
  const root = new X509Certificate(Buffer.from(APPLE_ROOT_CA_G3, "base64"));
  assert.equal(root.fingerprint256, "63:34:3A:BF:B8:9A:6A:03:EB:B5:7E:9B:3F:5F:A7:BE:7C:4F:5C:75:6F:30:17:B3:A8:C4:88:C3:65:3E:91:79");
  assert.match(root.subject, /Apple Root CA - G3/);
  process.env.APPLE_APP_ID = String(APP_ID);
  await refused(liveAppleReader().transaction(await signer.sign(purchase())));
  assert.equal(liveAppleReader().online, true);
});
