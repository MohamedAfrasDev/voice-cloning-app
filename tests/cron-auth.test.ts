import assert from "node:assert/strict";
import { test } from "node:test";
import { isAuthorizedCron } from "@/lib/cron-auth";

const SECRET = "a".repeat(40);

test("accepts the configured secret as a bearer token", () => {
  assert.equal(isAuthorizedCron(`Bearer ${SECRET}`, SECRET), true);
});

test("rejects a missing, malformed or wrong credential", () => {
  for (const header of [
    null,
    "",
    SECRET,
    `Basic ${SECRET}`,
    `bearer ${SECRET}`,
    `Bearer ${SECRET}x`,
    `Bearer ${"b".repeat(40)}`,
    "Bearer ",
  ]) {
    assert.equal(isAuthorizedCron(header, SECRET), false, String(header));
  }
});

test("fails closed when no usable secret is configured", () => {
  assert.equal(isAuthorizedCron("Bearer ", ""), false);
  assert.equal(isAuthorizedCron("Bearer undefined", undefined), false);
  // Too short to trust, even when the caller presents it exactly.
  assert.equal(isAuthorizedCron("Bearer short", "short"), false);
});
