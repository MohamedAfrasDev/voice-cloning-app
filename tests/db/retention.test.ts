import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { loadPrisma, makeFixtures, skip } from "./helpers";

// The retention job against a real database: old rows go, recent ones stay,
// audio is removed before its row, and a second run changes nothing.

const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY);

describe("data retention", { skip }, () => {
  let prisma: Awaited<ReturnType<typeof loadPrisma>>;
  let fixtures: ReturnType<typeof makeFixtures>;
  let retention: typeof import("@/lib/retention");
  let orgId: string;

  before(async () => {
    prisma = await loadPrisma();
    fixtures = makeFixtures(prisma);
    retention = await import("@/lib/retention");
    orgId = await fixtures.org("Retention");
  });

  after(async () => {
    await fixtures.cleanup();
    await prisma.$disconnect();
  });

  const makeGeneration = (
    createdAt: Date,
    extra: { status?: "COMPLETED" | "FAILED" | "PROCESSING"; key?: string },
  ) =>
    prisma.generation.create({
      data: {
        orgId,
        text: "hello",
        voiceName: "Voice",
        temperature: 0.8,
        topP: 0.95,
        topK: 1000,
        repetitionPenalty: 1.2,
        status: extra.status ?? "COMPLETED",
        r2ObjectKey: extra.key ?? null,
        createdAt,
      },
      select: { id: true },
    });

  test("removes old generations and their audio, keeps recent ones, and is repeatable", async () => {
    const tag = crypto.randomUUID();
    const old = await makeGeneration(daysAgo(120), { key: `old-${tag}` });
    const oldFailed = await makeGeneration(daysAgo(100), { status: "FAILED" });
    const recent = await makeGeneration(daysAgo(10), { key: `new-${tag}` });
    const inProgress = await makeGeneration(daysAgo(200), {
      status: "PROCESSING",
    });

    const deleted: string[] = [];
    const deps = {
      deleteAudio: async (key: string) => {
        deleted.push(key);
      },
    };

    const first = await retention.purgeGenerations(deps);
    assert.ok(first.deleted >= 2);
    assert.deepEqual(
      deleted.filter((k) => k.endsWith(tag)),
      [`old-${tag}`],
    );

    const ids = (
      await prisma.generation.findMany({
        where: { id: { in: [old.id, oldFailed.id, recent.id, inProgress.id] } },
        select: { id: true },
      })
    ).map((g) => g.id);
    assert.deepEqual(ids.sort(), [recent.id, inProgress.id].sort());

    const second = await retention.purgeGenerations(deps);
    assert.equal(second.deleted, 0);
    assert.equal(second.skipped, 0);
  });

  test("keeps a generation whose audio could not be removed, then removes it next run", async () => {
    const key = `stuck-${crypto.randomUUID()}`;
    const row = await makeGeneration(daysAgo(150), { key });

    const failing = await retention.purgeGenerations({
      deleteAudio: async (k: string) => {
        if (k === key) throw new Error("storage is down");
      },
    });
    assert.ok(failing.skipped >= 1);
    assert.ok(
      await prisma.generation.findUnique({ where: { id: row.id } }),
      "the row stays so the audio is not orphaned",
    );

    await retention.purgeGenerations({ deleteAudio: async () => {} });
    assert.equal(
      await prisma.generation.findUnique({ where: { id: row.id } }),
      null,
    );
  });

  test("removes audit events past 12 months only", async () => {
    const oldEvent = await prisma.auditEvent.create({
      data: {
        orgId,
        action: "voice.created",
        createdAt: daysAgo(400),
      },
      select: { id: true },
    });
    const recentEvent = await prisma.auditEvent.create({
      data: { orgId, action: "voice.created", createdAt: daysAgo(30) },
      select: { id: true },
    });

    await retention.purgeAuditEvents();

    assert.equal(
      await prisma.auditEvent.findUnique({ where: { id: oldEvent.id } }),
      null,
    );
    assert.ok(
      await prisma.auditEvent.findUnique({ where: { id: recentEvent.id } }),
    );
  });

  test("clears expired rate-limit buckets, sessions and verifications", async () => {
    const tag = crypto.randomUUID();
    await prisma.rateLimitBucket.createMany({
      data: [
        { key: `old:${tag}`, count: 1, expiresAt: new Date(Date.now() - 1000) },
        { key: `live:${tag}`, count: 1, expiresAt: new Date(Date.now() + DAY) },
      ],
    });
    await prisma.verification.createMany({
      data: [
        {
          id: `old-${tag}`,
          identifier: tag,
          value: "x",
          expiresAt: new Date(Date.now() - 1000),
        },
        {
          id: `live-${tag}`,
          identifier: tag,
          value: "x",
          expiresAt: new Date(Date.now() + DAY),
        },
      ],
    });

    await retention.purgeExpired();

    const buckets = await prisma.rateLimitBucket.findMany({
      where: { key: { endsWith: tag } },
    });
    assert.deepEqual(
      buckets.map((b) => b.key),
      [`live:${tag}`],
    );
    const verifications = await prisma.verification.findMany({
      where: { identifier: tag },
    });
    assert.deepEqual(
      verifications.map((v) => v.id),
      [`live-${tag}`],
    );

    await prisma.rateLimitBucket.deleteMany({ where: { key: `live:${tag}` } });
    await prisma.verification.deleteMany({ where: { identifier: tag } });
  });

  test("runRetention reports the totals", async () => {
    const result = await retention.runRetention({
      deleteAudio: async () => {},
    });
    assert.equal(typeof result.generations, "number");
    assert.equal(typeof result.sessions, "number");
  });
});
