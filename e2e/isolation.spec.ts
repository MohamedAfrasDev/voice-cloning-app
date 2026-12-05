import { expect, test } from "@playwright/test";
import { createWorkspace, newUser, signUp } from "./helpers";

test("one account never sees another account's workspace", async ({
  browser,
}) => {
  const alice = newUser("alice");
  const bob = newUser("bob");

  const aliceContext = await browser.newContext();
  const alicePage = await aliceContext.newPage();
  await signUp(alicePage, alice);
  await createWorkspace(alicePage, alice);

  const bobContext = await browser.newContext();
  const bobPage = await bobContext.newPage();
  await signUp(bobPage, bob);

  // Bob has no workspace yet, so the picker lists none of Alice's.
  await expect(
    bobPage.getByRole("heading", { name: /set up your workspace/i }),
  ).toBeVisible();
  await expect(bobPage.getByText(alice.workspace)).toHaveCount(0);

  await createWorkspace(bobPage, bob);
  await bobPage.goto("/settings");
  const account = bobPage.getByRole("region", { name: "Account" });
  await expect(account.getByText(bob.workspace)).toBeVisible();
  await expect(bobPage.getByText(alice.workspace)).toHaveCount(0);
  await expect(bobPage.getByText(alice.email)).toHaveCount(0);

  await aliceContext.close();
  await bobContext.close();
});
