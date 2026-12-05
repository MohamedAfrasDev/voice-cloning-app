import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";
import { MAX_CUSTOM_VOICES_PER_ORG } from "@/lib/limits";
import { loadPrisma, skip } from "./helpers";

describe("createVoiceWithinCap", { skip }, () => {
  let prisma: Awaited<ReturnType<typeof loadPrisma>>;
  let create: typeof import("@/lib/voices").createVoiceWithinCap;

  const orgIds: string[] = [];

  async function orgWithVoices(count: number) {
    const orgId = randomUUID();
    orgIds.push(orgId);
    await prisma.voice.createMany({
      data: Array.from({ length: count }, (_, i) => ({
        name: `voice ${i}`,
        variant: "CUSTOM" as const,
        orgId,
      })),
    });
    return orgId;
  }

  const countVoices = (orgId: string) =>
    prisma.voice.count({ where: { orgId, variant: "CUSTOM" } });

  const newVoice = (orgId: string) =>
    create({ name: "new", variant: "CUSTOM", orgId });

  before(async () => {
    prisma = await loadPrisma();
    ({ createVoiceWithinCap: create } = await import("@/lib/voices"));
  });

  after(async () => {
    await prisma.voice.deleteMany({ where: { orgId: { in: orgIds } } });
    await prisma.$disconnect();
  });

  test("creates a voice below the cap", async () => {
    const orgId = await orgWithVoices(1);

    assert.ok(await newVoice(orgId));
    assert.equal(await countVoices(orgId), 2);
  });

  test("refuses at the cap and adds nothing", async () => {
    const orgId = await orgWithVoices(MAX_CUSTOM_VOICES_PER_ORG);

    assert.equal(await newVoice(orgId), null);
    assert.equal(await countVoices(orgId), MAX_CUSTOM_VOICES_PER_ORG);
  });

  test("concurrent requests can't go past the cap", async () => {
    const orgId = await orgWithVoices(MAX_CUSTOM_VOICES_PER_ORG - 1);

    const results = await Promise.all(
      Array.from({ length: 6 }, () => newVoice(orgId)),
    );

    assert.equal(results.filter(Boolean).length, 1);
    assert.equal(await countVoices(orgId), MAX_CUSTOM_VOICES_PER_ORG);
  });

  test("another organization's voices don't count", async () => {
    await orgWithVoices(MAX_CUSTOM_VOICES_PER_ORG);
    const orgId = await orgWithVoices(0);

    assert.ok(await newVoice(orgId));
  });

  test("stores who confirmed consent, when, and under which terms", async () => {
    const orgId = await orgWithVoices(0);
    const consentAt = new Date();

    const voice = await create({
      name: "consented",
      variant: "CUSTOM",
      orgId,
      consentAt,
      consentUserId: "user-1",
      consentVersion: "2026-12-03",
    });

    assert.ok(voice);
    const saved = await prisma.voice.findUniqueOrThrow({
      where: { id: voice.id },
    });
    assert.equal(saved.consentAt?.getTime(), consentAt.getTime());
    assert.equal(saved.consentUserId, "user-1");
    assert.equal(saved.consentVersion, "2026-12-03");
  });
});
