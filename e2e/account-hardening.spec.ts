import { expect, test } from "@playwright/test";
import {
  assignClientAddress,
  createWorkspace,
  linkFromEmail,
  newUser,
  sentEmails,
  signUp,
  signUpUnverified,
} from "./helpers";

const NEW_PASSWORD = "e2e-NewPassw0rd!-long";

test.describe("email verification", () => {
  test("an unverified account cannot sign in, and is sent a new link", async ({
    page,
  }) => {
    const user = newUser("unverified");
    await signUpUnverified(page, user);

    await page.goto("/sign-in");
    await page.locator("#email").fill(user.email);
    await page.locator("#password").fill(user.password);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(
      page.getByRole("heading", { name: "Check your email" }),
    ).toBeVisible();
    // The sign-up email plus the one sent by this attempt.
    await linkFromEmail(user.email, "Verify your email", { count: 2 });

    // And the account stays closed until the link is used.
    await page.goto("/settings");
    await expect(page).toHaveURL(/\/sign-in$/);
  });

  test("the link verifies the account and signs the person in", async ({
    page,
  }) => {
    const user = newUser("verify");
    await signUpUnverified(page, user);

    await page.goto(await linkFromEmail(user.email, "Verify your email"));

    await expect(page).toHaveURL(/\/onboarding/);
    await expect(
      page.getByRole("heading", { name: /set up your workspace/i }),
    ).toBeVisible();
  });
});

test.describe("password reset", () => {
  test("resets the password, ends other sessions and retires the link", async ({
    browser,
  }) => {
    const user = newUser("reset");

    // A session on one device...
    const deviceA = await browser.newContext();
    const pageA = await deviceA.newPage();
    await signUp(pageA, user);
    await createWorkspace(pageA, user);

    // ...and a reset requested from another.
    const deviceB = await browser.newContext();
    const pageB = await deviceB.newPage();
    await assignClientAddress(pageB);
    await pageB.goto("/sign-in");
    // Opened directly: during a client-side navigation both pages briefly
    // exist and share field ids.
    await expect(
      pageB.getByRole("link", { name: "Forgot password?" }),
    ).toHaveAttribute("href", "/forgot-password");
    await pageB.goto("/forgot-password");
    await pageB.locator("#email").fill(user.email);
    await pageB.getByRole("button", { name: "Send reset link" }).click();
    await expect(
      pageB.getByRole("heading", { name: "Check your email" }),
    ).toBeVisible();

    const link = await linkFromEmail(user.email, "Reset your");
    await pageB.goto(link);
    await expect(pageB).toHaveURL(/\/reset-password\?token=/);
    await pageB.locator("#new-password").fill(NEW_PASSWORD);
    await pageB.getByRole("button", { name: "Save new password" }).click();

    await expect(pageB).toHaveURL(/\/sign-in\?reset=1/);
    await expect(pageB.getByRole("status")).toContainText("Password updated");

    // The new password works and the old one does not.
    await pageB.locator("#email").fill(user.email);
    await pageB.locator("#password").fill(user.password);
    await pageB.getByRole("button", { name: "Sign in" }).click();
    await expect(
      pageB.getByRole("alert").filter({ hasText: /invalid/i }),
    ).toBeVisible();

    await pageB.locator("#password").fill(NEW_PASSWORD);
    await pageB.getByRole("button", { name: "Sign in" }).click();
    await expect(pageB.getByRole("heading", { name: user.name })).toBeVisible();

    // The first device was signed out by the reset.
    await pageA.goto("/settings");
    await expect(pageA).toHaveURL(/\/sign-in$/);

    // The link is single use.
    await pageB.goto(link);
    await expect(
      pageB.getByRole("heading", { name: "This link isn't valid" }),
    ).toBeVisible();

    await deviceA.close();
    await deviceB.close();
  });

  test("answers the same for an address with no account, and sends nothing", async ({
    page,
  }) => {
    const unknown = newUser("nobody").email;

    await assignClientAddress(page);
    await page.goto("/forgot-password");
    await page.locator("#email").fill(unknown);
    await page.getByRole("button", { name: "Send reset link" }).click();

    await expect(
      page.getByRole("heading", { name: "Check your email" }),
    ).toBeVisible();

    // Delivery happens after the response, so give it time to (not) arrive.
    await page.waitForTimeout(2000);
    expect(await sentEmails(unknown, "")).toHaveLength(0);
  });

  test("a made-up token is refused", async ({ page }) => {
    await page.goto("/reset-password?token=not-a-real-token");
    await page.locator("#new-password").fill(NEW_PASSWORD);
    await page.getByRole("button", { name: "Save new password" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: /invalid|expired/i }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/reset-password/);
  });
});
