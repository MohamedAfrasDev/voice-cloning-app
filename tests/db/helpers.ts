// Helpers for tests that need a real Postgres. They run only when
// TEST_DATABASE_URL points at a local database with the migrations applied
// (CI provides one); otherwise the suites are skipped.

const url = process.env.TEST_DATABASE_URL;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export const skip = url ? false : "TEST_DATABASE_URL is not set";

/** Imports the app's Prisma client against the test database. */
export async function loadPrisma() {
  if (!url) throw new Error("TEST_DATABASE_URL is not set");

  // These tests write and delete rows: never let them reach a shared database.
  if (!LOCAL_HOSTS.has(new URL(url).hostname)) {
    throw new Error("TEST_DATABASE_URL must point at localhost");
  }

  // lib/db/prisma reads this when it is first imported.
  process.env.DATABASE_URL = url;

  return (await import("@/lib/db/prisma")).prisma;
}

/** Creates users, organizations and memberships, and removes them afterwards. */
export function makeFixtures(prisma: Awaited<ReturnType<typeof loadPrisma>>) {
  const userIds: string[] = [];
  const orgIds: string[] = [];

  return {
    async user() {
      const id = crypto.randomUUID();
      userIds.push(id);
      await prisma.user.create({
        data: { id, name: "Test", email: `${id}@example.test` },
      });
      return id;
    },

    async org(name = "Org") {
      const id = crypto.randomUUID();
      orgIds.push(id);
      await prisma.organization.create({
        data: { id, name, slug: id, createdAt: new Date() },
      });
      return id;
    },

    member(userId: string, organizationId: string, role: string) {
      return prisma.member.create({
        data: {
          id: crypto.randomUUID(),
          userId,
          organizationId,
          role,
          createdAt: new Date(),
        },
      });
    },

    async cleanup() {
      await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    },
  };
}
