import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";
import { loadPrisma, skip } from "./helpers";

describe("consumeRateLimit", { skip }, () => {
  let prisma: Awaited<ReturnType<typeof loadPrisma>>;
  let consume: typeof import("@/lib/rate-limit").consumeRateLimit;

  before(async () => {
    prisma = await loadPrisma();
    ({ consumeRateLimit: consume } = await import("@/lib/rate-limit"));
  });

  after(async () => {
    await prisma.rateLimitBucket.deleteMany({ where: { key: { startsWith: "t-" } } });
    await prisma.$disconnect();
  });

  const limit = (max: number) => ({
    name: `t-${randomUUID()}`,
    limit: max,
    windowSeconds: 60,
  });

  test("allows requests up to the limit, then refuses", async () => {
    const rule = limit(3);

    for (let i = 0; i < 3; i++) assert.equal(await consume(rule, "org"), true);
    assert.equal(await consume(rule, "org"), false);
  });

  test("a refused request is not counted", async () => {
    const rule = limit(5);

    assert.equal(await consume(rule, "org", 3), true);
    assert.equal(await consume(rule, "org", 3), false);
    // Still 2 left: the refused 3 didn't use them up.
    assert.equal(await consume(rule, "org", 2), true);
    assert.equal(await consume(rule, "org", 1), false);
  });

  test("a cost above the limit is refused without creating a counter", async () => {
    const rule = limit(5);

    assert.equal(await consume(rule, "org", 6), false);
    const row = await prisma.rateLimitBucket.findUnique({
      where: { key: `${rule.name}:org` },
    });
    assert.equal(row, null);
  });

  test("subjects are counted separately", async () => {
    const rule = limit(1);

    assert.equal(await consume(rule, "org-a"), true);
    assert.equal(await consume(rule, "org-b"), true);
    assert.equal(await consume(rule, "org-a"), false);
  });

  test("the counter starts over once its window has passed", async () => {
    const rule = limit(1);

    assert.equal(await consume(rule, "org"), true);
    assert.equal(await consume(rule, "org"), false);

    await prisma.rateLimitBucket.update({
      where: { key: `${rule.name}:org` },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    assert.equal(await consume(rule, "org"), true);
  });

  test("concurrent requests can't both take the last slot", async () => {
    const rule = limit(5);

    const results = await Promise.all(
      Array.from({ length: 25 }, () => consume(rule, "org")),
    );

    assert.equal(results.filter(Boolean).length, 5);
  });
});
