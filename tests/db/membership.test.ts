import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";
import { loadPrisma, skip } from "./helpers";

describe("getMemberRoles", { skip }, () => {
  let prisma: Awaited<ReturnType<typeof loadPrisma>>;
  let getMemberRoles: typeof import("@/lib/auth/membership").getMemberRoles;

  const userIds: string[] = [];
  const orgIds: string[] = [];

  async function createUser() {
    const id = randomUUID();
    userIds.push(id);
    await prisma.user.create({
      data: { id, name: "Test", email: `${id}@example.test` },
    });
    return id;
  }

  async function createOrg() {
    const id = randomUUID();
    orgIds.push(id);
    await prisma.organization.create({
      data: { id, name: "Org", slug: id, createdAt: new Date() },
    });
    return id;
  }

  function addMember(userId: string, organizationId: string, role: string) {
    return prisma.member.create({
      data: { id: randomUUID(), userId, organizationId, role, createdAt: new Date() },
    });
  }

  before(async () => {
    prisma = await loadPrisma();
    ({ getMemberRoles } = await import("@/lib/auth/membership"));
  });

  after(async () => {
    // Members go with their user or organization.
    await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  });

  test("returns the member's roles", async () => {
    const [user, org] = [await createUser(), await createOrg()];
    await addMember(user, org, "member,admin");

    assert.deepEqual(await getMemberRoles(user, org), ["member", "admin"]);
  });

  test("returns null for someone who isn't a member", async () => {
    const [user, org] = [await createUser(), await createOrg()];

    assert.equal(await getMemberRoles(user, org), null);
  });

  test("membership in one organization grants nothing in another", async () => {
    const user = await createUser();
    const [mine, theirs] = [await createOrg(), await createOrg()];
    await addMember(user, mine, "owner");

    assert.deepEqual(await getMemberRoles(user, mine), ["owner"]);
    assert.equal(await getMemberRoles(user, theirs), null);
  });

  test("access ends as soon as the member is removed", async () => {
    const [user, org] = [await createUser(), await createOrg()];
    const member = await addMember(user, org, "admin");
    assert.deepEqual(await getMemberRoles(user, org), ["admin"]);

    await prisma.member.delete({ where: { id: member.id } });

    assert.equal(await getMemberRoles(user, org), null);
  });
});
