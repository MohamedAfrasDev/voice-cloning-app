import { expect, test } from "@playwright/test";
import { createWorkspace, newUser, signUp } from "./helpers";

test("an owner can open the activity page and export it", async ({ page }) => {
  const user = newUser("activity");
  await signUp(page, user);
  await createWorkspace(page, user);

  await page.goto("/settings");
  await page.getByRole("link", { name: "View activity" }).click();
  await expect(page).toHaveURL(/\/settings\/activity$/);
  await expect(
    page.getByRole("button", { name: /Filter by action/ }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Export CSV" })).toBeVisible();

  const csv = await page.request.get("/api/audit/export");
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-type"]).toContain("text/csv");
  expect(await csv.text()).toMatch(/^Time,Who,Action,/);
});

test("the export needs a signed-in workspace member", async ({ request }) => {
  const response = await request.get("/api/audit/export", { maxRedirects: 0 });
  // Either refused outright or sent to sign in; never the data.
  expect([302, 303, 307, 308, 401, 403]).toContain(response.status());
});
