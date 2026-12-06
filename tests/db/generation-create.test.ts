import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { TRPCError } from "@trpc/server";
import { loadPrisma, makeFixtures, skip } from "./helpers";

// Accepting and running a generation with a real database and rate limits, and
// fakes for everything outside the app: Polar, the speech model and storage.

describe("generation", { skip }, () => {
  let prisma: Awaited<ReturnType<typeof loadPrisma>>;
  let fixtures: ReturnType<typeof makeFixtures>;
  let service: typeof import("@/lib/generation-service");
  let consumeRateLimit: typeof import("@/lib/rate-limit").consumeRateLimit;
  let RATE_LIMITS: typeof import("@/lib/limits").RATE_LIMITS;
  type RunDeps = import("@/lib/generation-service").RunDeps;
  type EnqueueDeps = import("@/lib/generation-service").EnqueueDeps;

  const orgIds: string[] = [];
  const voiceIds: string[] = [];

  before(async () => {
    prisma = await loadPrisma();
    fixtures = makeFixtures(prisma);
    service = await import("@/lib/generation-service");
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
  function makeDeps(overrides: Partial<RunDeps & EnqueueDeps> = {}) {
    const calls = {
      subscription: 0,
      model: 0,
      uploads: [] as string[],
      usage: [] as unknown[],
    };
    const enqueue: EnqueueDeps = {
      hasActiveSubscription:
        overrides.hasActiveSubscription ??
        (async () => {
          calls.subscription++;
          return true;
        }),
    };
    const run: RunDeps = {
      generateAudio:
        overrides.generateAudio ??
        (async () => {
          calls.model++;
          return new ArrayBuffer(16);
        }),
      uploadAudio:
        overrides.uploadAudio ??
        (async ({ key }) => {
          calls.uploads.push(key);
        }),
      recordUsage:
        overrides.recordUsage ??
        ((usage) => {
          calls.usage.push(usage);
        }),
    };
    return { enqueue, run, calls };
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

  /** Accepts a request and runs it to the end. */
  async function generate(
    voiceInput: ReturnType<typeof input>,
    orgId: string,
    d: ReturnType<typeof makeDeps>,
  ) {
    const { id } = await service.enqueueGeneration(
      voiceInput,
      orgId,
      d.enqueue,
    );
    await service.runGeneration(id, d.run);
    return { id };
  }

  const bucket = (name: string, orgId: string) =>
    prisma.rateLimitBucket.findUnique({ where: { key: `${name}:${orgId}` } });

  const generationCount = (orgId: string) =>
    prisma.generation.count({ where: { orgId } });

  const dailyCount = async (orgId: string) =>
    (await bucket(RATE_LIMITS.generationCharacters.name, orgId))?.count ?? 0;

  const siteCount = async (name: string) =>
    (await prisma.rateLimitBucket.findUnique({ where: { key: `${name}:all` } }))
      ?.count ?? 0;

  const row = (id: string) =>
    prisma.generation.findUniqueOrThrow({ where: { id } });

  // Accepting a request

  test("a request is accepted and stored as pending, without running anything", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const d = makeDeps();

    const { id } = await service.enqueueGeneration(
      input(voiceId),
      orgId,
      d.enqueue,
    );

    const stored = await row(id);
    assert.equal(stored.status, "PENDING");
    assert.equal(stored.orgId, orgId);
    assert.equal(stored.text, "Hello there");
    assert.equal(stored.voiceName, "Test voice");
    assert.equal(stored.r2ObjectKey, null);
    assert.equal(d.calls.model, 0);
    assert.deepEqual(d.calls.uploads, []);
  });

  test("a workspace over its request limit is refused before Polar is asked", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const d = makeDeps();

    for (let i = 0; i < RATE_LIMITS.generationRequests.limit; i++) {
      assert.equal(
        await consumeRateLimit(RATE_LIMITS.generationRequests, orgId),
        true,
      );
    }

    await failsWith(
      service.enqueueGeneration(input(voiceId), orgId, d.enqueue),
      "TOO_MANY_REQUESTS",
      /Too many requests/,
    );
    assert.equal(d.calls.subscription, 0);
  });

  test("without a subscription nothing is stored and no quota is used", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const d = makeDeps({ hasActiveSubscription: async () => false });

    await failsWith(
      service.enqueueGeneration(input(voiceId), orgId, d.enqueue),
      "FORBIDDEN",
      /SUBSCRIPTION_REQUIRED/,
    );
    assert.equal(
      await bucket(RATE_LIMITS.generationCharacters.name, orgId),
      null,
    );
    assert.equal(await generationCount(orgId), 0);
  });

  test("when Polar is down the request fails; it is not served for free", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const d = makeDeps({
      hasActiveSubscription: async () => {
        throw new Error("polar down");
      },
    });

    await failsWith(
      service.enqueueGeneration(input(voiceId), orgId, d.enqueue),
      "SERVICE_UNAVAILABLE",
    );
    assert.equal(await generationCount(orgId), 0);
  });

  test("an unknown voice is not found, and uses no quota", async () => {
    const orgId = await newOrg();
    const d = makeDeps();

    await failsWith(
      service.enqueueGeneration(input("does-not-exist"), orgId, d.enqueue),
      "NOT_FOUND",
    );
    assert.equal(
      await bucket(RATE_LIMITS.generationCharacters.name, orgId),
      null,
    );
  });

  test("another workspace's voice is not found", async () => {
    const [orgA, orgB] = [await newOrg(), await newOrg()];
    const voiceOfA = await newVoice({ orgId: orgA });
    const d = makeDeps();

    await failsWith(
      service.enqueueGeneration(input(voiceOfA), orgB, d.enqueue),
      "NOT_FOUND",
    );

    // The owner can use it.
    const { id } = await service.enqueueGeneration(
      input(voiceOfA),
      orgA,
      d.enqueue,
    );
    assert.ok(id);
  });

  test("a voice without stored audio is refused", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice({ r2ObjectKey: null });
    const d = makeDeps();

    await failsWith(
      service.enqueueGeneration(input(voiceId), orgId, d.enqueue),
      "PRECONDITION_FAILED",
    );
  });

  test("text over the daily character limit is refused", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const d = makeDeps();
    const tooLong = "a".repeat(RATE_LIMITS.generationCharacters.limit + 1);

    await failsWith(
      service.enqueueGeneration(input(voiceId, tooLong), orgId, d.enqueue),
      "TOO_MANY_REQUESTS",
      /Daily character limit/,
    );
    assert.equal(await generationCount(orgId), 0);
  });

  test("the daily characters add up across requests", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const d = makeDeps();
    const half = "a".repeat(RATE_LIMITS.generationCharacters.limit / 2);

    await service.enqueueGeneration(input(voiceId, half), orgId, d.enqueue);
    await service.enqueueGeneration(input(voiceId, half), orgId, d.enqueue);
    await failsWith(
      service.enqueueGeneration(input(voiceId, "one more"), orgId, d.enqueue),
      "TOO_MANY_REQUESTS",
      /Daily character limit/,
    );
    assert.equal(await generationCount(orgId), 2);
  });

  test("the site-wide cap refuses the request and gives the workspace's quota back", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const d = makeDeps();
    const previous = process.env.SITE_DAILY_GENERATION_LIMIT;
    process.env.SITE_DAILY_GENERATION_LIMIT = "0";

    try {
      await failsWith(
        service.enqueueGeneration(input(voiceId), orgId, d.enqueue),
        "TOO_MANY_REQUESTS",
        /site has reached/,
      );
    } finally {
      if (previous === undefined)
        delete process.env.SITE_DAILY_GENERATION_LIMIT;
      else process.env.SITE_DAILY_GENERATION_LIMIT = previous;
    }
    assert.equal(await generationCount(orgId), 0);
    assert.equal(await dailyCount(orgId), 0);
  });

  test("ids are unique per generation", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const d = makeDeps();

    const first = await service.enqueueGeneration(
      input(voiceId),
      orgId,
      d.enqueue,
    );
    const second = await service.enqueueGeneration(
      input(voiceId),
      orgId,
      d.enqueue,
    );
    assert.notEqual(first.id, second.id);
    assert.equal(await generationCount(orgId), 2);
  });

  // Doing the work

  test("a run stores the audio, completes the generation and reports usage", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const d = makeDeps();

    const { id } = await generate(input(voiceId), orgId, d);

    const done = await row(id);
    assert.equal(done.status, "COMPLETED");
    assert.equal(done.error, null);
    assert.equal(done.r2ObjectKey, `generations/orgs/${orgId}/${id}`);
    assert.ok(done.startedAt && done.completedAt);
    assert.deepEqual(d.calls.uploads, [`generations/orgs/${orgId}/${id}`]);
    assert.equal(d.calls.usage.length, 1);
    assert.deepEqual(
      { ...(d.calls.usage[0] as object), occurredAt: undefined },
      { generationId: id, orgId, characters: 11, occurredAt: undefined },
    );
  });

  test("running the same generation twice does the work once", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const d = makeDeps();

    const { id } = await generate(input(voiceId), orgId, d);
    await service.runGeneration(id, d.run);

    assert.equal(d.calls.model, 1);
    assert.equal(d.calls.usage.length, 1);
  });

  test("a model failure fails the generation with a safe message and gives quota back", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const d = makeDeps({ generateAudio: async () => null });
    const sitesBefore = await siteCount("site-characters");

    const { id } = await generate(input(voiceId, "x".repeat(40)), orgId, d);

    const failed = await row(id);
    assert.equal(failed.status, "FAILED");
    assert.match(failed.error ?? "", /Failed to generate audio/);
    assert.equal(d.calls.usage.length, 0);
    assert.equal(await dailyCount(orgId), 0);
    assert.equal(await siteCount("site-characters"), sitesBefore);
  });

  test("a storage failure fails the generation and reports no usage", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const d = makeDeps({
      uploadAudio: async () => {
        throw new Error("r2 down: secret-detail");
      },
    });

    const { id } = await generate(input(voiceId), orgId, d);

    const failed = await row(id);
    assert.equal(failed.status, "FAILED");
    assert.match(failed.error ?? "", /Failed to store/);
    // The provider's detail is not shown to the user.
    assert.ok(!(failed.error ?? "").includes("secret-detail"));
    assert.equal(failed.r2ObjectKey, null);
    assert.equal(d.calls.usage.length, 0);
    assert.equal(await dailyCount(orgId), 0);
  });

  test("a voice deleted before the run fails it", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice({ orgId });
    const d = makeDeps();

    const { id } = await service.enqueueGeneration(
      input(voiceId),
      orgId,
      d.enqueue,
    );
    await prisma.voice.delete({ where: { id: voiceId } });
    await service.runGeneration(id, d.run);

    assert.equal((await row(id)).status, "FAILED");
    assert.equal(d.calls.model, 0);
  });

  // Generations that never finish

  test("the sweep fails generations stuck in progress and refunds them once", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const d = makeDeps();

    const { id } = await service.enqueueGeneration(
      input(voiceId),
      orgId,
      d.enqueue,
    );
    await prisma.generation.update({
      where: { id },
      data: {
        status: "PROCESSING",
        startedAt: new Date(Date.now() - 60 * 60_000),
      },
    });
    assert.ok((await dailyCount(orgId)) > 0);

    assert.ok((await service.failStuckGenerations()) >= 1);
    const failed = await row(id);
    assert.equal(failed.status, "FAILED");
    assert.match(failed.error ?? "", /took too long/);
    assert.equal(await dailyCount(orgId), 0);

    // A second sweep finds nothing to refund again.
    await service.failStuckGenerations();
    assert.equal(await dailyCount(orgId), 0);
  });

  test("the sweep fails old pending requests too", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const d = makeDeps();

    const { id } = await service.enqueueGeneration(
      input(voiceId),
      orgId,
      d.enqueue,
    );
    await prisma.generation.update({
      where: { id },
      data: { createdAt: new Date(Date.now() - 60 * 60_000) },
    });

    await service.failStuckGenerations();
    assert.equal((await row(id)).status, "FAILED");
  });

  test("the sweep leaves recent and finished generations alone", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const d = makeDeps();

    const recent = await service.enqueueGeneration(
      input(voiceId),
      orgId,
      d.enqueue,
    );
    const finished = await generate(input(voiceId), orgId, d);
    await prisma.generation.update({
      where: { id: finished.id },
      data: { createdAt: new Date(Date.now() - 60 * 60_000) },
    });

    await service.failStuckGenerations();
    assert.equal((await row(recent.id)).status, "PENDING");
    assert.equal((await row(finished.id)).status, "COMPLETED");
  });

  test("a worker that finishes after the sweep failed it does not bill it", async () => {
    const orgId = await newOrg();
    const voiceId = await newVoice();
    const d = makeDeps();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const slow = makeDeps({
      generateAudio: async () => {
        await gate;
        return new ArrayBuffer(16);
      },
    });

    const { id } = await service.enqueueGeneration(
      input(voiceId),
      orgId,
      d.enqueue,
    );
    const running = service.runGeneration(id, slow.run);

    // Wait until the worker has claimed it, then let the sweep end it.
    for (let i = 0; i < 50 && (await row(id)).status !== "PROCESSING"; i++) {
      await new Promise((r) => setTimeout(r, 20));
    }
    await service.failGeneration(
      id,
      "Generation took too long. Please try again",
    );
    release();
    await running;

    assert.equal((await row(id)).status, "FAILED");
    assert.equal(slow.calls.usage.length, 0);
  });
});
