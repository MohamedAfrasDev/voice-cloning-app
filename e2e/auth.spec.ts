import { expect, test } from "@playwright/test";
import { createWorkspace, newUser, signUp } from "./helpers";

test.describe("signed out", () => {
  test("shows the landing page and leads to sign-up", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    await page.getByRole("link", { name: "Get started" }).first().click();
    await expect(page).toHaveURL(/\/sign-up$/);
    await expect(
      page.getByRole("heading", { name: "Create your account" }),
    ).toBeVisible();
  });

  test("keeps Terms and Privacy public", async ({ page }) => {
    for (const path of ["/terms", "/privacy"]) {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    }
  });

  test("redirects private pages to sign-in", async ({ page }) => {
    for (const path of ["/settings", "/voices", "/text-to-speech"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/sign-in$/);
    }
  });
});

test.describe("account lifecycle", () => {
  test("signs up, creates a workspace, signs out and back in", async ({
    page,
  }) => {
    const user = newUser("lifecycle");

    await signUp(page, user);
    await createWorkspace(page, user);

    await page.goto("/settings");
    // The sidebar repeats these, so look only inside the Account section.
    const account = page.getByRole("region", { name: "Account" });
    await expect(account.getByText(user.email)).toBeVisible();
    await expect(account.getByText(user.workspace)).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/sign-in$/);

    // Signed out, the private page is closed again.
    await page.goto("/settings");
    await expect(page).toHaveURL(/\/sign-in$/);

    await page.locator("#email").fill(user.email);
    await page.locator("#password").fill(user.password);
    await page.getByRole("button", { name: "Sign in" }).click();

    // One workspace, so there is nothing to choose: straight into it.
    await expect(page.getByRole("heading", { name: user.name })).toBeVisible();
    await expect(page).not.toHaveURL(/\/onboarding/);
  });

  test("asks which workspace to open only when there is more than one", async ({
    page,
  }) => {
    const user = newUser("twospaces");
    const second = `${user.workspace} Two`;

    await signUp(page, user);
    await createWorkspace(page, user);

    await page.goto("/onboarding?new=1");
    await page.locator("#org-name").fill(second);
    await page.getByRole("button", { name: "Create workspace" }).click();
    await expect(page.getByRole("heading", { name: user.name })).toBeVisible();

    await page.goto("/settings");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/sign-in$/);

    await page.locator("#email").fill(user.email);
    await page.locator("#password").fill(user.password);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/onboarding/);
    await expect(
      page.getByRole("heading", { name: "Choose a workspace" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: user.workspace, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: second, exact: true }),
    ).toBeVisible();

    await page.getByRole("button", { name: second, exact: true }).click();
    await expect(page.getByRole("heading", { name: user.name })).toBeVisible();
  });

  test("rejects a wrong password without signing in", async ({ page }) => {
    const user = newUser("wrongpw");
    await signUp(page, user);
    await createWorkspace(page, user);
    await page.goto("/settings");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/sign-in$/);

    await page.locator("#email").fill(user.email);
    await page.locator("#password").fill("not-the-password");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByText(/invalid/i)).toBeVisible();
    await expect(page).toHaveURL(/\/sign-in$/);
  });

  test("sends a new account to onboarding until it has a workspace", async ({
    page,
  }) => {
    const user = newUser("onboarding");
    await signUp(page, user);

    await page.goto("/");
    await expect(page).toHaveURL(/\/onboarding/);

    // Too short a name is refused before anything is created.
    await page.getByLabel("Workspace name").fill("x");
    await page.getByRole("button", { name: "Create workspace" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "at least 2" }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/onboarding/);
  });
});
