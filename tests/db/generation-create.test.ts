import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { TRPCError } from "@trpc/server";
import { loadPrisma, makeFixtures, skip } from "./helpers";

// createGeneration with a real database and rate limits, and fakes for
// everything outside the app: Polar, the speech model and audio storage.

describe("createGeneration", { skip }, () => {
  let prisma: Awaited<ReturnType<typeof loadPrisma>>;
  let fixtures: ReturnType<typeof makeFixtures>;
  let createGeneration: typeof import("@/lib/generation-service").createGeneration;
  let consumeRateLimit: typeof import("@/lib/rate-limit").consumeRateLimit;
  let RATE_LIMITS: typeof import("@/lib/limits").RATE_LIMITS;
  type Deps = import("@/lib/generation-service").GenerationDeps;

  const orgIds: string[] = [];
  const voiceIds: string[] = [];

  before(async () => {
    prisma = await loadPrisma();
    fixtures = makeFixtures(prisma);
    ({ createGeneration } = await import("@/lib/generation-service"));
    ({ consumeRateLimit } = await import("@/lib/rate-limit"));
    ({ RATE_LIMITS } = await import("@/lib/limits"));
  });

  after(async () => {
    await prisma.voice.deleteMany({ where: { id: { in: voiceIds } } });
    await fixtures.cleanup();
    await prisma.rateLimitBucket.deleteMany({
      where: {
        OR: [
          { key: { in: ["site-generations:all", "site-characters:all"] } },
          ...orgIds.map((id) => ({ key: { endsWith: `:${id}` } })),
        ],
      },
    });
    await prisma.$disconnect();
  });

  async function newOrg() {
    const id = await fixtures.org();
    orgIds.push(id);
    return id;
  }

  async function newVoice({
    orgId,
    r2ObjectKey = "voices/test/sample",
  }: { orgId?: string; r2ObjectKey?: string | null } = {}) {
    const voice = await prisma.voice.create({
      data: {
        name: "Test voice",
        variant: orgId ? "CUSTOM" : "SYSTEM",
        orgId: orgId ?? null,
        r2ObjectKey,
      },
    });
    voiceIds.push(voice.id);
    return voice.id;
  }

  /** Deps that succeed, and record what was called. */
  function makeDeps(overrides: Partial<Deps> = {}) {
    const calls = {
      subscription: 0,
      model: 0,
      uploads: [] as string[],
      usage: [] as unknown[],
    };
    const deps: Deps = {
      hasActiveSubscription: async () => {
        calls.subscription++;
        return true;
      },
      generateAudio: async () => {
        calls.model++;
        return new ArrayBuffer(16);
      },
      uploadAudio: async ({ key }) => {
        calls.uploads.push(key);
      },
      recordUsage: (usage) => {
        calls.usage.push(usage);
      },
      ...overrides,
    };
    return { deps, calls };
  }

  const input = (voiceId: string, text = "Hello there") => ({
    text,
    voiceId,
    temperature: 0.8,
    topP: 0.95,
    topK: 1000,
    repetitionPenalty: 1.2,
  });

  async function failsWith(
    promise: Promise<unknown>,
    code: string,
    message?: RegExp,
  ) {
    try {
      await promise;
    } catch (err) {
      assert.ok(err instanceof TRPCError, `expected a TRPCError, got ${err}`);
      assert.equal(err.code, code);
      if (message) assert.match(err.message, message);
      return;
    }
    assert.fail("expected the call to throw");
  }

  const bucket = (name: string, orgId: string) =>
    prisma.rateLimitBucket.findUnique({ where: { key: `${name}:${orgId}` } });

  const generationCount = (orgId: string) =>
    prisma.generation.count({ where: { orgId } });

  test("a generation is stored, uploaded and reported for billing", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const { deps, calls } = makeDeps();

    const { id } = await createGeneration(input(voiceId), orgId, deps);

    const row = await prisma.generation.findUniqueOrThrow({ where: { id } });
    assert.equal(row.orgId, orgId);
    assert.equal(row.text, "Hello there");
    assert.equal(row.voiceName, "Test voice");
    assert.equal(row.r2ObjectKey, `generations/orgs/${orgId}/${id}`);
    assert.deepEqual(calls.uploads, [`generations/orgs/${orgId}/${id}`]);
    assert.equal(calls.usage.length, 1);
    assert.deepEqual(
      { ...(calls.usage[0] as object), occurredAt: undefined },
      { generationId: id, orgId, characters: 11, occurredAt: undefined },
    );
  });

  test("a workspace over its request limit is refused before Polar is asked", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const { deps, calls } = makeDeps();

    for (let i = 0; i < RATE_LIMITS.generationRequests.limit; i++) {
      assert.equal(
        await consumeRateLimit(RATE_LIMITS.generationRequests, orgId),
        true,
      );
    }

    await failsWith(
      createGeneration(input(voiceId), orgId, deps),
      "TOO_MANY_REQUESTS",
      /Too many requests/,
    );
    assert.equal(calls.subscription, 0);
    assert.equal(calls.model, 0);
  });

  test("without a subscription nothing runs and no quota is used", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const { deps, calls } = makeDeps({
      hasActiveSubscription: async () => false,
    });

    await failsWith(
      createGeneration(input(voiceId), orgId, deps),
      "FORBIDDEN",
      /SUBSCRIPTION_REQUIRED/,
    );
    assert.equal(calls.model, 0);
    assert.equal(
      await bucket(RATE_LIMITS.generationCharacters.name, orgId),
      null,
    );
    assert.equal(await generationCount(orgId), 0);
  });

  test("when Polar is down the request fails; it is not served for free", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const { deps, calls } = makeDeps({
      hasActiveSubscription: async () => {
        throw new Error("polar down");
      },
    });

    await failsWith(
      createGeneration(input(voiceId), orgId, deps),
      "SERVICE_UNAVAILABLE",
    );
    assert.equal(calls.model, 0);
    assert.equal(await generationCount(orgId), 0);
  });

  test("an unknown voice is not found, and uses no quota", async () => {
    const orgId = await newOrg();
    const { deps, calls } = makeDeps();

    await failsWith(
      createGeneration(input("does-not-exist"), orgId, deps),
      "NOT_FOUND",
    );
    assert.equal(calls.model, 0);
    assert.equal(
      await bucket(RATE_LIMITS.generationCharacters.name, orgId),
      null,
    );
  });

  test("another workspace's voice is not found", async () => {
    const [orgA, orgB] = [await newOrg(), await newOrg()];
    const voiceOfA = await newVoice({ orgId: orgA });
    const { deps, calls } = makeDeps();

    await failsWith(createGeneration(input(voiceOfA), orgB, deps), "NOT_FOUND");
    assert.equal(calls.model, 0);

    // The owner can use it.
    const { id } = await createGeneration(input(voiceOfA), orgA, deps);
    assert.ok(id);
  });

  test("a voice without stored audio is refused", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice({ r2ObjectKey: null });
    const { deps, calls } = makeDeps();

    await failsWith(
      createGeneration(input(voiceId), orgId, deps),
      "PRECONDITION_FAILED",
    );
    assert.equal(calls.model, 0);
  });

  test("text over the daily character limit is refused before the model", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const { deps, calls } = makeDeps();
    const tooLong = "a".repeat(RATE_LIMITS.generationCharacters.limit + 1);

    await failsWith(
      createGeneration(input(voiceId, tooLong), orgId, deps),
      "TOO_MANY_REQUESTS",
      /Daily character limit/,
    );
    assert.equal(calls.model, 0);
  });

  test("the daily characters add up across generations", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const { deps, calls } = makeDeps();
    const half = "a".repeat(RATE_LIMITS.generationCharacters.limit / 2);

    await createGeneration(input(voiceId, half), orgId, deps);
    await createGeneration(input(voiceId, half), orgId, deps);
    await failsWith(
      createGeneration(input(voiceId, "one more"), orgId, deps),
      "TOO_MANY_REQUESTS",
      /Daily character limit/,
    );
    assert.equal(calls.model, 2);
  });

  test("the site-wide cap stops generation before the model", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const { deps, calls } = makeDeps();
    const previous = process.env.SITE_DAILY_GENERATION_LIMIT;
    process.env.SITE_DAILY_GENERATION_LIMIT = "0";

    try {
      await failsWith(
        createGeneration(input(voiceId), orgId, deps),
        "TOO_MANY_REQUESTS",
        /site has reached/,
      );
    } finally {
      if (previous === undefined)
        delete process.env.SITE_DAILY_GENERATION_LIMIT;
      else process.env.SITE_DAILY_GENERATION_LIMIT = previous;
    }
    assert.equal(calls.model, 0);
    assert.equal(await generationCount(orgId), 0);
  });

  test("a model failure stores nothing and reports no usage", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const { deps, calls } = makeDeps({ generateAudio: async () => null });

    await failsWith(
      createGeneration(input(voiceId), orgId, deps),
      "INTERNAL_SERVER_ERROR",
      /Failed to generate audio/,
    );
    assert.equal(await generationCount(orgId), 0);
    assert.equal(calls.usage.length, 0);
  });

  test("a storage failure removes the row and reports no usage", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const { deps, calls } = makeDeps({
      uploadAudio: async () => {
        throw new Error("r2 down");
      },
    });

    await failsWith(
      createGeneration(input(voiceId), orgId, deps),
      "INTERNAL_SERVER_ERROR",
      /Failed to store/,
    );
    assert.equal(await generationCount(orgId), 0);
    assert.equal(calls.usage.length, 0);
  });

  test("ids are unique per generation", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const { deps } = makeDeps();

    const first = await createGeneration(input(voiceId), orgId, deps);
    const second = await createGeneration(input(voiceId), orgId, deps);
    assert.notEqual(first.id, second.id);
    assert.equal(await generationCount(orgId), 2);
  });
});
