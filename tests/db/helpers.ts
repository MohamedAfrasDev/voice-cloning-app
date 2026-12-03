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
