import assert from "node:assert/strict";
import test from "node:test";
import { appPlatform, appToken } from "../lib/supabase/app-token";

const h = (o: Record<string, string>) => new Headers(o);
const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2ln-_X";

test("the app's token is read only from the app", () => {
  assert.equal(appToken(h({ authorization: `Bearer ${jwt}`, "x-storyloop-app": "ios" })), jwt);
  assert.equal(appToken(h({ authorization: `Bearer ${jwt}` })), null);
  assert.equal(appToken(h({ "x-storyloop-app": "ios" })), null);
});

test("anything that is not a whole token is refused", () => {
  for (const bad of ["Bearer", "Bearer abc", `Basic ${jwt}`, `Bearer ${jwt} extra`, `Bearer ${jwt}\t; x`, "Bearer a.b"]) {
    assert.equal(appToken(h({ authorization: bad, "x-storyloop-app": "ios" })), null, bad);
  }
});

test("only platforms we know are named", () => {
  assert.equal(appPlatform(h({ "x-storyloop-app": "ios" })), "ios");
  assert.equal(appPlatform(h({ "x-storyloop-app": "windows" })), null);
});
