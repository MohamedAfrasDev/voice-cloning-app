import assert from "node:assert/strict";
import { test } from "node:test";
import { checkHealth } from "@/lib/health";

test("a database that answers is up", async () => {
  const health = await checkHealth(async () => 1, "abcdef1234567");
  assert.deepEqual(health, { ok: true, database: "up", version: "abcdef1" });
});

test("a database that errors is down", async () => {
  const health = await checkHealth(async () => {
    throw new Error("connection refused");
  }, undefined);
  assert.deepEqual(health, { ok: false, database: "down", version: null });
});

test("a database that hangs is down once the timeout passes", async () => {
  const health = await checkHealth(() => new Promise(() => {}), undefined, 20);
  assert.equal(health.ok, false);
  assert.equal(health.database, "down");
});

test("the error is not leaked", async () => {
  const health = await checkHealth(async () => {
    throw new Error("password authentication failed for user postgres");
  }, undefined);
  assert.ok(!JSON.stringify(health).includes("password"));
});
