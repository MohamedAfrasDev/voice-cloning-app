import { expect, type Page } from "@playwright/test";

export const PASSWORD = "e2e-Passw0rd!-long";

/** A fresh identity per test keeps the suite independent of database state. */
export function newUser(label: string) {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return {
    name: `E2E ${label}`,
    email: `e2e-${label}-${id}@example.test`,
    password: PASSWORD,
    workspace: `E2E Studio ${id}`,
  };
}

type User = ReturnType<typeof newUser>;

// Random start: a restarted worker must not reuse addresses already counted.
let nextClient = Math.floor(Math.random() * 60_000);

/**
 * Better Auth rate-limits auth routes per client IP. Every test browser acts
 * as its own client, as separate visitors would, instead of sharing one
 * address and tripping the limit.
 */
export async function assignClientAddress(page: Page) {
  const n = nextClient++;
  await page.context().setExtraHTTPHeaders({
    "x-forwarded-for": `10.${Math.floor(n / 62_500) + 1}.${Math.floor(n / 250) % 250}.${(n % 250) + 1}`,
  });
}

const MAIL = "http://localhost:3101";

type Sent = { to: string; subject: string; text: string };

/** Emails the app sent to an address whose subject contains `subject`. */
export async function sentEmails(to: string, subject: string) {
  const response = await fetch(`${MAIL}/outbox?to=${encodeURIComponent(to)}`);
  const all = (await response.json()) as Sent[];
  return all.filter((m) => m.subject.includes(subject));
}

/** The link in the newest matching email, waiting for it to arrive. */
export async function linkFromEmail(
  to: string,
  subject: string,
  { count = 1 }: { count?: number } = {},
) {
  await expect
    .poll(async () => (await sentEmails(to, subject)).length, {
      message: `waiting for "${subject}" email to ${to}`,
    })
    .toBeGreaterThanOrEqual(count);

  const [latest] = (await sentEmails(to, subject)).slice(-1);
  const link = latest.text.match(/https?:\/\/\S+/)?.[0];
  if (!link) throw new Error("No link in the email");
  return link;
}

/** Creates the account and stops at "check your email". */
export async function signUpUnverified(page: Page, user: User) {
  await assignClientAddress(page);
  await page.goto("/sign-up");
  await page.locator("#name").fill(user.name);
  await page.locator("#email").fill(user.email);
  await page.locator("#password").fill(user.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(
    page.getByRole("heading", { name: "Check your email" }),
  ).toBeVisible();
}

/** Creates the account and follows the verification link, as a person would. */
export async function signUp(page: Page, user: User) {
  await signUpUnverified(page, user);
  await page.goto(await linkFromEmail(user.email, "Verify your email"));
  await expect(page).toHaveURL(/\/onboarding/);
}

export async function createWorkspace(page: Page, user: User) {
  await page.getByLabel("Workspace name").fill(user.workspace);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByRole("heading", { name: user.name })).toBeVisible();
}
