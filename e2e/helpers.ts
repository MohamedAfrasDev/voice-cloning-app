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

export async function signUp(page: Page, user: User) {
  await page.goto("/sign-up");
  await page.getByLabel("Name", { exact: true }).fill(user.name);
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding/);
}

export async function createWorkspace(page: Page, user: User) {
  await page.getByLabel("Workspace name").fill(user.workspace);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByRole("heading", { name: user.name })).toBeVisible();
}
