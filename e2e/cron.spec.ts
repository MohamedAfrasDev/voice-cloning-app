import { expect, test } from "@playwright/test";

const ENDPOINT = "/api/cron/retry-usage";
const SECRET = "e2e-only-cron-secret-e2e-only-cron-secret";

// maxRedirects: 0 so a redirect to the sign-in page shows up as a failure
// instead of being followed to a 200.
test.describe("billing retry endpoint", () => {
  test("refuses a call with no credential", async ({ request }) => {
    const response = await request.post(ENDPOINT, { maxRedirects: 0 });
    expect(response.status()).toBe(401);
  });

  test("refuses a wrong secret", async ({ request }) => {
    const response = await request.post(ENDPOINT, {
      headers: { authorization: "Bearer not-the-secret" },
      maxRedirects: 0,
    });
    expect(response.status()).toBe(401);
  });

  test("does not accept GET", async ({ request }) => {
    const response = await request.get(ENDPOINT, {
      headers: { authorization: `Bearer ${SECRET}` },
      maxRedirects: 0,
    });
    expect(response.status()).toBe(405);
  });

  test("runs with the right secret and has nothing to send", async ({
    request,
  }) => {
    const response = await request.post(ENDPOINT, {
      headers: { authorization: `Bearer ${SECRET}` },
      maxRedirects: 0,
    });
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ sent: 0, failed: 0, expired: 0 });
  });
});
