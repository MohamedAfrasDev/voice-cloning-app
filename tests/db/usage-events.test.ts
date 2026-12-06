import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";
import { loadPrisma, skip } from "./helpers";

describe("usage events", { skip }, () => {
  let prisma: Awaited<ReturnType<typeof loadPrisma>>;
  let recordUsage: typeof import("@/lib/usage-events").recordUsage;
  let retryPendingUsageEvents: typeof import("@/lib/usage-events").retryPendingUsageEvents;
  type Usage = import("@/lib/usage-events").GenerationUsage;

  const orgIds: string[] = [];

  before(async () => {
    prisma = await loadPrisma();
    ({ recordUsage, retryPendingUsageEvents } =
      await import("@/lib/usage-events"));
  });

  after(async () => {
    await prisma.pendingUsageEvent.deleteMany({
      where: { orgId: { in: orgIds } },
    });
    await prisma.$disconnect();
  });

  // A unique "workspace" per test, so retries only touch this test's rows.
  const newOrgId = () => {
    const id = `usage-test-${randomUUID()}`;
    orgIds.push(id);
    return id;
  };

  const usage = (
    orgId: string,
    generationId: string = randomUUID(),
  ): Usage => ({
    generationId,
    orgId,
    characters: 42,
    occurredAt: new Date("2026-12-01T10:00:00Z"),
  });

  const pending = (orgId: string) =>
    prisma.pendingUsageEvent.findMany({
      where: { orgId },
      orderBy: { generationId: "asc" },
    });

  test("usage Polar accepts is sent once and not kept", async () => {
    const orgId = newOrgId();
    const sent: Usage[] = [];

    await recordUsage(usage(orgId), async (u) => {
      sent.push(u);
    });

    assert.equal(sent.length, 1);
    assert.deepEqual(await pending(orgId), []);
  });

  test("usage Polar rejects is kept to retry, and never throws", async () => {
    const orgId = newOrgId();
    const event = usage(orgId);

    await recordUsage(event, async () => {
      throw new Error("polar down");
    });

    const rows = await pending(orgId);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].generationId, event.generationId);
    assert.equal(rows[0].characters, 42);
  });

  test("recording the same failed generation twice keeps one row", async () => {
    const orgId = newOrgId();
    const event = usage(orgId);
    const fail = async () => {
      throw new Error("polar down");
    };

    await recordUsage(event, fail);
    await recordUsage(event, fail);

    assert.equal((await pending(orgId)).length, 1);
  });

  test("a retry sends pending events and removes only those that succeed", async () => {
    const orgId = newOrgId();
    const [a, b, c] = ["a", "b", "c"].map((p) =>
      usage(orgId, `${p}-${randomUUID()}`),
    );
    for (const event of [a, b, c]) {
      await prisma.pendingUsageEvent.create({ data: event });
    }

    const result = await retryPendingUsageEvents({ orgId }, async (u) => {
      if (u.generationId === b.generationId) throw new Error("still down");
    });

    assert.equal(result.sent, 2);
    assert.equal(result.failed, 1);
    assert.match(String(result.lastError), /still down/);
    assert.deepEqual(
      (await pending(orgId)).map((r) => r.generationId),
      [b.generationId],
    );
  });

  test("a failing event doesn't block the ones after it", async () => {
    const orgId = newOrgId();
    const ids = ["a", "b", "c", "d"].map((p) => `${p}-${randomUUID()}`);
    for (const id of ids) {
      await prisma.pendingUsageEvent.create({ data: usage(orgId, id) });
    }
    const attempted: string[] = [];

    const result = await retryPendingUsageEvents({ orgId }, async (u) => {
      attempted.push(u.generationId);
      if (u.generationId === ids[0]) throw new Error("bad event");
    });

    assert.deepEqual(attempted, ids);
    assert.equal(result.sent, 3);
    assert.equal(result.failed, 1);
  });

  test("a retry attempts no more than its limit", async () => {
    const orgId = newOrgId();
    for (const p of ["a", "b", "c"]) {
      await prisma.pendingUsageEvent.create({
        data: usage(orgId, `${p}-${randomUUID()}`),
      });
    }

    const result = await retryPendingUsageEvents(
      { orgId, limit: 2 },
      async () => {},
    );

    assert.equal(result.sent, 2);
    assert.equal((await pending(orgId)).length, 1);
  });

  test("a retry for one workspace leaves the others alone", async () => {
    const [mine, other] = [newOrgId(), newOrgId()];
    await prisma.pendingUsageEvent.create({ data: usage(mine) });
    await prisma.pendingUsageEvent.create({ data: usage(other) });

    await retryPendingUsageEvents({ orgId: mine }, async () => {});

    assert.equal((await pending(mine)).length, 0);
    assert.equal((await pending(other)).length, 1);
  });

  test("nothing pending is a clean no-op", async () => {
    const orgId = newOrgId();
    let calls = 0;

    const result = await retryPendingUsageEvents({ orgId }, async () => {
      calls++;
    });

    assert.deepEqual(
      { sent: result.sent, failed: result.failed },
      { sent: 0, failed: 0 },
    );
    assert.equal(calls, 0);
  });
});
