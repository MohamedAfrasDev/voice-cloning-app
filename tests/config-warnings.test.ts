import assert from "node:assert/strict";
import { test } from "node:test";
import { configWarnings } from "@/lib/config-warnings";

const good = {
  APP_URL: "https://app.example.com",
  BETTER_AUTH_URL: "https://app.example.com",
  POLAR_SERVER: "production",
  CRON_SECRET: "x".repeat(32),
  RESEND_API_KEY: "key",
  EMAIL_FROM: "App <noreply@example.com>",
};

test("a correct production setup has no warnings", () => {
  assert.deepEqual(configWarnings(good), []);
});

test("local addresses are flagged by name", () => {
  const warnings = configWarnings({
    ...good,
    APP_URL: "http://localhost:3000",
    BETTER_AUTH_URL: "http://127.0.0.1:3000",
  });
  assert.equal(warnings.length, 2);
  assert.match(warnings[0], /APP_URL/);
  assert.match(warnings[1], /BETTER_AUTH_URL/);
});

test("the sandbox billing server is flagged", () => {
  assert.equal(configWarnings({ ...good, POLAR_SERVER: "sandbox" }).length, 1);
  assert.equal(configWarnings({ ...good, POLAR_SERVER: undefined }).length, 1);
});

test("a missing or short cron secret is flagged", () => {
  assert.equal(configWarnings({ ...good, CRON_SECRET: undefined }).length, 1);
  assert.equal(configWarnings({ ...good, CRON_SECRET: "short" }).length, 1);
});

test("unconfigured email is flagged", () => {
  assert.equal(
    configWarnings({ ...good, RESEND_API_KEY: undefined }).length,
    1,
  );
  assert.equal(configWarnings({ ...good, EMAIL_FROM: undefined }).length, 1);
});

test("a warning never contains a secret's value", () => {
  const warnings = configWarnings({
    ...good,
    CRON_SECRET: "short-secret-value",
  });
  assert.ok(!warnings.join(" ").includes("short-secret-value"));
});
