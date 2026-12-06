import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;

// The suite needs a Postgres database with the migrations applied. Billing,
// storage and speech run against local stand-ins (see e2e/fake-*). CI provides
// all of it; locally, point E2E_DATABASE_URL at a throwaway database, never at real data.
const databaseUrl = process.env.E2E_DATABASE_URL;
if (!databaseUrl) {
  throw new Error(
    "Set E2E_DATABASE_URL to a throwaway Postgres database with migrations applied.",
  );
}

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      // Records outgoing email so tests can follow verification and reset links.
      command: "node e2e/fake-mail-server.mjs",
      url: "http://localhost:3101/outbox",
      reuseExistingServer: !process.env.CI,
    },
    {
      // Polar: customers, checkout and usage events, kept in memory.
      command: "node e2e/fake-polar-server.mjs",
      url: "http://localhost:3102/__test/events",
      reuseExistingServer: !process.env.CI,
    },
    {
      // The speech model (3103) and audio storage (3104).
      command: "node e2e/fake-speech-server.mjs",
      url: "http://localhost:3103/__test/requests",
      reuseExistingServer: !process.env.CI,
    },
    {
    command: process.env.CI
      ? `npx next start --port ${PORT}`
      : `npx next dev --port ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      DATABASE_URL: databaseUrl,
      DATABASE_URL_UNPOOLED: databaseUrl,
      BETTER_AUTH_SECRET: "e2e-only-secret-e2e-only-secret-0123456789",
      BETTER_AUTH_URL: baseURL,
      APP_URL: baseURL,
      CRON_SECRET: "e2e-only-cron-secret-e2e-only-cron-secret",
      // Billing, storage and speech go to the local stand-ins.
      POLAR_SERVER: "sandbox",
      POLAR_ACCESS_TOKEN: "e2e-token",
      POLAR_PRODUCT_ID: "e2e-product",
      POLAR_BASE_URL: "http://localhost:3102",
      R2_ACCOUNT_ID: "e2e",
      R2_BUCKET_NAME: "e2e-bucket",
      R2_ACCESS_KEY_ID: "e2e-key",
      R2_SECRET_ACCESS_KEY: "e2e-secret",
      R2_ENDPOINT: "http://localhost:3104",
      CHATTERBOX_API_URL: "http://localhost:3103",
      CHATTERBOX_API_KEY: "e2e-key",
      // Email goes to the local stand-in, which turns verification on.
      RESEND_API_KEY: "e2e-unused",
      EMAIL_FROM: "Live Voice <noreply@example.test>",
      RESEND_API_URL: "http://localhost:3101",
    },
    },
  ],
});
