import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { loadPrisma, makeFixtures, skip } from "./helpers";

describe("data lifecycle", { skip }, () => {
  let prisma: Awaited<ReturnType<typeof loadPrisma>>;
  let fixtures: ReturnType<typeof makeFixtures>;
  let planAccountDeletion: typeof import("@/lib/data-deletion").planAccountDeletion;

  before(async () => {
    prisma = await loadPrisma();
    fixtures = makeFixtures(prisma);
    ({ planAccountDeletion } = await import("@/lib/data-deletion"));
  });

  after(async () => {
    await fixtures.cleanup();
    await prisma.$disconnect();
  });

  describe("planAccountDeletion", () => {
    test("a workspace where the user is the only member goes with the account", async () => {
      const [user, org] = [await fixtures.user(), await fixtures.org()];
      await fixtures.member(user, org, "owner");

      assert.deepEqual(await planAccountDeletion(user), {
        deleteOrganizationIds: [org],
        blockedBy: [],
      });
    });

    test("the only owner of a workspace with other members is blocked", async () => {
      const [owner, member] = [await fixtures.user(), await fixtures.user()];
      const org = await fixtures.org("Team");
      await fixtures.member(owner, org, "owner");
      await fixtures.member(member, org, "member");

      assert.deepEqual(await planAccountDeletion(owner), {
        deleteOrganizationIds: [],
        blockedBy: [{ id: org, name: "Team" }],
      });
    });

    test("an owner may leave when another owner remains", async () => {
      const [first, second] = [await fixtures.user(), await fixtures.user()];
      const org = await fixtures.org();
      await fixtures.member(first, org, "owner");
      await fixtures.member(second, org, "owner");

      assert.deepEqual(await planAccountDeletion(first), {
        deleteOrganizationIds: [],
        blockedBy: [],
      });
    });

    test("a plain member can always leave and leaves the workspace alone", async () => {
      const [owner, member] = [await fixtures.user(), await fixtures.user()];
      const org = await fixtures.org();
      await fixtures.member(owner, org, "owner");
      await fixtures.member(member, org, "member");

      assert.deepEqual(await planAccountDeletion(member), {
        deleteOrganizationIds: [],
        blockedBy: [],
      });
    });
  });

  test("deleting an organization removes its voices and generations", async () => {
    const org = await fixtures.org();
    const other = await fixtures.org();

    await prisma.voice.create({
      data: { name: "v", variant: "CUSTOM", orgId: org },
    });
    await prisma.generation.create({
      data: {
        orgId: org,
        text: "t",
        voiceName: "v",
        temperature: 1,
        topP: 1,
        topK: 1,
        repetitionPenalty: 1,
      },
    });
    const kept = await prisma.voice.create({
      data: { name: "kept", variant: "CUSTOM", orgId: other },
    });

    await prisma.organization.delete({ where: { id: org } });

    assert.equal(await prisma.voice.count({ where: { orgId: org } }), 0);
    assert.equal(await prisma.generation.count({ where: { orgId: org } }), 0);
    assert.ok(await prisma.voice.findUnique({ where: { id: kept.id } }));
  });

  test("system voices have no organization and are unaffected", async () => {
    const voice = await prisma.voice.create({
      data: { name: "system-test", variant: "SYSTEM" },
    });

    try {
      assert.equal(voice.orgId, null);
    } finally {
      await prisma.voice.delete({ where: { id: voice.id } });
    }
  });

  test("a voice can't point at an organization that doesn't exist", async () => {
    await assert.rejects(
      prisma.voice.create({
        data: { name: "orphan", variant: "CUSTOM", orgId: "missing-org" },
      }),
    );
  });

  test("a user can't be added to the same organization twice", async () => {
    const [user, org] = [await fixtures.user(), await fixtures.org()];
    await fixtures.member(user, org, "member");

    await assert.rejects(fixtures.member(user, org, "admin"));
  });
});
