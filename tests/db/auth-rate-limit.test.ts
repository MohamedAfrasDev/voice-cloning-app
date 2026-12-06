import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { loadPrisma, skip } from "./helpers";

// Better Auth's limits are stored in the database, so they hold across server
// instances. This builds an auth instance with the app's own limit settings and
// calls it as clients on different addresses would.

const BASE = "http://localhost:3999";
const RUN = Date.now().toString(36);

describe("authentication rate limits", { skip }, () => {
  let prisma: Awaited<ReturnType<typeof loadPrisma>>;
  let handler: (request: Request) => Promise<Response>;
  const addresses: string[] = [];

  // A fresh address per test, so tests never share a count.
  const newAddress = () => {
    // Valid IPv4: Better Auth ignores anything else. Random, so reruns against
    // the same database don't meet earlier counts.
    const n = Math.floor(Math.random() * 60_000);
    const address = `10.${100 + (n % 100)}.${Math.floor(n / 250) % 250}.${(n % 250) + 1}`;
    addresses.push(address);
    return address;
  };

  const requestReset = (address: string) =>
    handler(
      new Request(`${BASE}/api/auth/request-password-reset`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: BASE,
          "x-forwarded-for": address,
        },
        body: JSON.stringify({
          email: `nobody-${RUN}@example.test`,
          redirectTo: `${BASE}/reset-password`,
        }),
      }),
    );

  before(async () => {
    prisma = await loadPrisma();

    const { betterAuth } = await import("better-auth");
    const { prismaAdapter } = await import("better-auth/adapters/prisma");
    const { authRateLimit } = await import("@/lib/auth/rate-limits");

    const auth = betterAuth({
      baseURL: BASE,
      secret: "test-only-secret-test-only-secret-0123456789",
      database: prismaAdapter(prisma, { provider: "postgresql" }),
      emailAndPassword: {
        enabled: true,
        sendResetPassword: async () => {},
      },
      // Off outside production unless asked for.
      rateLimit: { ...authRateLimit, enabled: true },
    });
    handler = auth.handler;
  });

  after(async () => {
    await prisma.rateLimit.deleteMany({
      where: { OR: addresses.map((a) => ({ key: { startsWith: `${a}|` } })) },
    });
    await prisma.$disconnect();
  });

  test("a client over the limit is refused", async () => {
    const address = newAddress();

    for (let i = 0; i < 3; i++) {
      const response = await requestReset(address);
      assert.notEqual(response.status, 429, `request ${i + 1} was limited`);
    }

    const refused = await requestReset(address);
    assert.equal(refused.status, 429);
    assert.ok(Number(refused.headers.get("x-retry-after")) > 0);
  });

  test("the count is kept in the database", async () => {
    const address = newAddress();
    await requestReset(address);
    await requestReset(address);

    const rows = await prisma.rateLimit.findMany({
      where: { key: { startsWith: `${address}|` } },
    });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].count, 2);
  });

  test("another client is not affected", async () => {
    const busy = newAddress();
    for (let i = 0; i < 4; i++) await requestReset(busy);
    assert.equal((await requestReset(busy)).status, 429);

    const other = await requestReset(newAddress());
    assert.notEqual(other.status, 429);
  });
});
