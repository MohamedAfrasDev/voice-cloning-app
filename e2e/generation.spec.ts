import { expect, test } from "@playwright/test";
import { Client } from "pg";
import { createWorkspace, newUser, signUp } from "./helpers";

// A new workspace subscribes through checkout, then generates speech. Billing,
// the speech model and storage are the local stand-ins in e2e/fake-*.

const POLAR = "http://localhost:3102";
const SPEECH = "http://localhost:3103";

// The generator needs a voice with stored audio; the fake model ignores it.
// Plain SQL, so the suite doesn't load the app's generated database client.
async function seedVoice(name: string) {
  const client = new Client({ connectionString: process.env.E2E_DATABASE_URL });
  await client.connect();
  const id = crypto.randomUUID();
  await client.query(
    `INSERT INTO "Voice" ("id", "name", "variant", "r2ObjectKey", "updatedAt")
     VALUES ($1, $2, 'SYSTEM', 'voices/system/e2e.wav', now())`,
    [id, name],
  );
  return {
    async remove() {
      await client.query(`DELETE FROM "Voice" WHERE "id" = $1`, [id]);
      await client.end();
    },
  };
}

test("a workspace subscribes, then generates speech in place", async ({
  page,
}) => {
  const user = newUser("generate");
  // Sorts first, so it is the voice the form starts with.
  const voice = await seedVoice(`Aaa E2E voice ${Date.now()}`);

  try {
    await fetch(`${POLAR}/__test/reset`, { method: "POST" });
    await signUp(page, user);
    await createWorkspace(page, user);

    await page.goto("/text-to-speech");
    const text = page.getByLabel("Text to convert to speech");
    await text.fill("Hello from the end to end test.");

    // Without a subscription the request is refused and offers checkout.
    await page.getByRole("button", { name: "Generate Speech" }).click();
    await expect(page.getByText("Subscription required")).toBeVisible();

    await page.getByRole("button", { name: "Subscribe" }).click();
    await expect(page).toHaveURL(/localhost:3102\/checkout\//);
    await page.getByRole("button", { name: "Pay now" }).click();
    await expect(page).toHaveURL(/localhost:3100/);

    // Subscribed: generating now shows the result without leaving the page.
    await page.goto("/text-to-speech");
    await page
      .getByLabel("Text to convert to speech")
      .fill("Hello from the end to end test.");
    await page.evaluate(() => {
      (window as unknown as { stayed: boolean }).stayed = true;
    });

    const audio = page.waitForResponse(
      (r) => r.url().includes("/api/audio/") && r.status() === 200,
    );
    await page.getByRole("button", { name: "Generate Speech" }).click();

    await expect(page).toHaveURL(/\/text-to-speech\/[^/]+$/);
    await expect(page.getByText("Voice preview")).toBeVisible();
    await expect(
      page.getByText("Hello from the end to end test.").last(),
    ).toBeVisible();
    await audio;
    // Still the same page: nothing navigated or reloaded.
    expect(
      await page.evaluate(
        () => (window as unknown as { stayed?: boolean }).stayed,
      ),
    ).toBe(true);

    // The model was asked once, and Polar was told about the usage.
    const requests = (await (
      await fetch(`${SPEECH}/__test/requests`)
    ).json()) as { prompt: string }[];
    expect(requests).toHaveLength(1);
    expect(requests[0].prompt).toBe("Hello from the end to end test.");

    await expect
      .poll(async () => {
        const events = (await (
          await fetch(`${POLAR}/__test/events`)
        ).json()) as {
          name: string;
        }[];
        return events.map((e) => e.name);
      })
      .toEqual(["tts_generation"]);

    // Open the generation on its own page and generate again from there.
    const firstUrl = page.url();
    await page.goto(firstUrl);
    await expect(page.getByText("Voice preview")).toBeVisible();
    const field = page.getByLabel("Text to convert to speech");
    await expect(field).toHaveValue("Hello from the end to end test.");

    await field.fill("A second take from the detail page.");
    await page.getByRole("button", { name: "Generate Speech" }).click();

    await expect(page).not.toHaveURL(firstUrl);
    await expect(page).toHaveURL(/\/text-to-speech\/[^/]+$/);
    await expect(
      page.getByText("A second take from the detail page.").last(),
    ).toBeVisible();

    const all = (await (await fetch(`${SPEECH}/__test/requests`)).json()) as {
      prompt: string;
    }[];
    expect(all.map((r) => r.prompt)).toEqual([
      "Hello from the end to end test.",
      "A second take from the detail page.",
    ]);

    // A slow model: the form answers at once and the preview says so, then the
    // result replaces it without any reload.
    await fetch(`${SPEECH}/__test/delay`, {
      method: "POST",
      body: JSON.stringify({ ms: 3000 }),
    });
    try {
      await page
        .getByLabel("Text to convert to speech")
        .fill("A slow one that takes a few seconds.");
      await page.getByRole("button", { name: "Generate Speech" }).click();

      await expect(page.getByText("Generating your audio")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Generate Speech" }),
      ).toBeEnabled();
      await expect(page.getByText("Voice preview")).toBeVisible({
        timeout: 15_000,
      });
      await expect(page.getByText("Generating your audio")).toBeHidden();
    } finally {
      await fetch(`${SPEECH}/__test/delay`, {
        method: "POST",
        body: JSON.stringify({ ms: 0 }),
      });
    }
  } finally {
    await voice.remove().catch(() => {});
  }
});

test("an email already billed under another workspace cannot start checkout", async ({
  page,
}) => {
  const user = newUser("duplicate");
  const voice = await seedVoice(`Aaa E2E voice ${Date.now()}`);

  try {
    await fetch(`${POLAR}/__test/reset`, { method: "POST" });
    // Polar already knows this email, under a different workspace.
    await fetch(`${POLAR}/__test/customers`, {
      method: "POST",
      body: JSON.stringify({
        external_id: "another-workspace",
        email: user.email,
      }),
    });

    await signUp(page, user);
    await createWorkspace(page, user);

    await page.goto("/text-to-speech");
    await page
      .getByLabel("Text to convert to speech")
      .fill("Hello from the duplicate email test.");
    await page.getByRole("button", { name: "Generate Speech" }).click();
    await expect(page.getByText("Subscription required")).toBeVisible();

    await page.getByRole("button", { name: "Subscribe" }).click();

    // Explained in the app, instead of Polar failing with "already subscribed".
    await expect(
      page.getByText(/already billed under another workspace/),
    ).toBeVisible();
    await expect(page).toHaveURL(/localhost:3100/);
  } finally {
    await voice.remove().catch(() => {});
  }
});
