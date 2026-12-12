import test from "node:test";
import assert from "node:assert/strict";
import { createDevAuthStore, resolveConfiguredEnvPassword } from "./devAuthStore";

test("resolveConfiguredEnvPassword ignores empty values and placeholder", () => {
  assert.equal(resolveConfiguredEnvPassword(undefined), "");
  assert.equal(resolveConfiguredEnvPassword("   "), "");
  assert.equal(resolveConfiguredEnvPassword("MY_DEV_PASSWORD"), "");
  assert.equal(resolveConfiguredEnvPassword("  secret-prof  "), "secret-prof");
});

test("unconfigured store requires initial setup and rejects login with 503 + needsSetup", async () => {
  const store = createDevAuthStore();
  assert.deepEqual(store.getStatus(undefined), {
    configured: false,
    mode: "unconfigured",
  });

  const res = await store.verifyPassword("anything", undefined);
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.status, 503);
    assert.equal(res.needsSetup, true);
  }
});

test("first-run claim hashes password, unlocks login, and locks subsequent claims", async () => {
  const store = createDevAuthStore();

  const tooShort = await store.claimInitialPassword("abc", undefined);
  assert.equal(tooShort.ok, false);
  if (!tooShort.ok) assert.equal(tooShort.status, 400);

  const claimed = await store.claimInitialPassword("mon-code-classe", undefined);
  assert.deepEqual(claimed, { ok: true, mode: "claimed" });
  assert.deepEqual(store.getStatus(undefined), {
    configured: true,
    mode: "claimed",
  });

  const secondClaim = await store.claimInitialPassword("autre-code", undefined);
  assert.equal(secondClaim.ok, false);
  if (!secondClaim.ok) assert.equal(secondClaim.status, 409);

  const validLogin = await store.verifyPassword("mon-code-classe", undefined);
  assert.deepEqual(validLogin, { ok: true, mode: "claimed" });

  const invalidLogin = await store.verifyPassword("mauvais-code", undefined);
  assert.equal(invalidLogin.ok, false);
  if (!invalidLogin.ok) assert.equal(invalidLogin.status, 401);
});

test("concurrent first-run claims only allow one winner", async () => {
  const store = createDevAuthStore();
  const [first, second] = await Promise.all([
    store.claimInitialPassword("code-alpha", undefined),
    store.claimInitialPassword("code-beta", undefined),
  ]);

  const successes = [first, second].filter((r) => r.ok);
  const conflicts = [first, second].filter((r) => !r.ok && r.status === 409);
  assert.equal(successes.length, 1);
  assert.equal(conflicts.length, 1);
});

test("configured env password always overrides claimed fallback and blocks setup", async () => {
  const store = createDevAuthStore();
  const claimed = await store.claimInitialPassword("claimed-pass", undefined);
  assert.equal(claimed.ok, true);

  assert.deepEqual(store.getStatus("env-override-pass"), {
    configured: true,
    mode: "env",
  });

  const blockedSetup = await store.claimInitialPassword("new-pass", "env-override-pass");
  assert.equal(blockedSetup.ok, false);
  if (!blockedSetup.ok) assert.equal(blockedSetup.status, 409);

  const oldPassRejected = await store.verifyPassword("claimed-pass", "env-override-pass");
  assert.equal(oldPassRejected.ok, false);
  if (!oldPassRejected.ok) assert.equal(oldPassRejected.status, 401);

  const envPassAccepted = await store.verifyPassword("env-override-pass", "env-override-pass");
  assert.deepEqual(envPassAccepted, { ok: true, mode: "env" });
});
