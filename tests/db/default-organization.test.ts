import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { loadPrisma, makeFixtures, skip } from "./helpers";

describe("onlyOrganizationId", { skip }, () => {
  let fixtures: ReturnType<typeof makeFixtures>;
  let onlyOrganizationId: typeof import("@/lib/auth/default-organization").onlyOrganizationId;

  before(async () => {
    const prisma = await loadPrisma();
    fixtures = makeFixtures(prisma);
    ({ onlyOrganizationId } = await import("@/lib/auth/default-organization"));
  });

  after(() => fixtures.cleanup());

  test("returns the workspace when the user has exactly one", async () => {
    const user = await fixtures.user();
    const org = await fixtures.org();
    await fixtures.member(user, org, "owner");

    assert.equal(await onlyOrganizationId(user), org);
  });

  test("returns null when the user has none", async () => {
    const user = await fixtures.user();

    assert.equal(await onlyOrganizationId(user), null);
  });

  test("returns null when the user has several, so they choose", async () => {
    const user = await fixtures.user();
    await fixtures.member(user, await fixtures.org(), "owner");
    await fixtures.member(user, await fixtures.org(), "member");

    assert.equal(await onlyOrganizationId(user), null);
  });

  test("only counts the user's own memberships", async () => {
    const user = await fixtures.user();
    const other = await fixtures.user();
    const org = await fixtures.org();
    await fixtures.member(user, org, "owner");
    await fixtures.member(other, org, "member");
    await fixtures.member(other, await fixtures.org(), "owner");

    assert.equal(await onlyOrganizationId(user), org);
    assert.equal(await onlyOrganizationId(other), null);
  });
});
