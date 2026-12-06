import assert from "node:assert/strict";
import { test } from "node:test";
import { isPublicPath, landingRewrite } from "@/lib/public-routes";

test("sign-in, legal pages and the auth API are public", () => {
  for (const path of [
    "/sign-in",
    "/sign-up",
    "/forgot-password",
    "/reset-password",
    "/terms",
    "/privacy",
    "/welcome",
    "/api/auth/sign-in/email",
    "/api/cron/retry-usage",
    "/api/health",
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
    "/api/cron-admin",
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

test("signed-out visitors get the landing page at the home address", () => {
  assert.equal(landingRewrite("/", false), "/welcome");
});

test("signed-in users keep the dashboard, and other paths are untouched", () => {
  assert.equal(landingRewrite("/", true), null);
  assert.equal(landingRewrite("/voices", false), null);
  assert.equal(landingRewrite("/welcome", false), null);
});
