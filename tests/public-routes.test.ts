import assert from "node:assert/strict";
import { test } from "node:test";
import { isPublicPath } from "@/lib/public-routes";

test("sign-in, legal pages and the auth API are public", () => {
  for (const path of [
    "/sign-in",
    "/sign-up",
    "/terms",
    "/privacy",
    "/api/auth/sign-in/email",
    "/monitoring",
  ]) {
    assert.ok(isPublicPath(path), path);
  }
});

test("only whole path segments match, not look-alike prefixes", () => {
  for (const path of [
    "/terms-admin",
    "/privacy2",
    "/sign-in-as/someone",
    "/api/authority",
    "/monitoring-private",
  ]) {
    assert.ok(!isPublicPath(path), path);
  }
});

test("app pages and data routes need a session", () => {
  for (const path of ["/", "/voices", "/settings", "/api/trpc/voices.getAll", "/api/voices/abc", "/api/audio/abc"]) {
    assert.ok(!isPublicPath(path), path);
  }
});
