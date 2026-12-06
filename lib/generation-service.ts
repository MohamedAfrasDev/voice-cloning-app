import * as Sentry from "@sentry/nextjs";
import { TRPCError } from "@trpc/server";
import { SUBSCRIPTION_REQUIRED } from "@/app/(dashboard)/features/billing/lib/error-codes";
import { prisma } from "@/lib/db/prisma";
import { RATE_LIMITS } from "@/lib/limits";
import { consumeRateLimit, refundRateLimit } from "@/lib/rate-limit";
import { siteDailyLimits } from "@/lib/site-limits";
import type { GenerationUsage } from "@/lib/usage-events";

export interface GenerationInput {
  text: string;
  voiceId: string;
  temperature: number;
  topP: number;
  topK: number;
  repetitionPenalty: number;
}

/** A generation that is still in progress for longer than this has been lost. */
export const GENERATION_TIMEOUT_MINUTES = 10;

// Messages here are shown to the user, so none carries a provider's detail.
const FAILED_AUDIO = "Failed to generate audio. Please try again";
const FAILED_STORE = "Failed to store the generated audio. Please try again";
const FAILED_VOICE = "The voice is no longer available";
const FAILED_TIMEOUT = "Generation took too long. Please try again";

/** What accepting a request needs from outside the app. */
export interface EnqueueDeps {
  hasActiveSubscription(orgId: string): Promise<boolean>;
}

/**
 * What doing the work needs from outside the app: the speech model, audio
 * storage and usage reporting. Tests pass fakes; the database is always real.
 */
export interface RunDeps {
  /** The audio, or null when the model failed or returned something else. */
  generateAudio(params: {
    prompt: string;
    voiceKey: string;
    temperature: number;
    topP: number;
    topK: number;
    repetitionPenalty: number;
  }): Promise<ArrayBuffer | null>;
  uploadAudio(params: { buffer: Buffer; key: string }): Promise<unknown>;
  /** Called once the generation is stored. Must not throw. */
  recordUsage(usage: GenerationUsage): void;
}

/**
 * Accepts a request: runs every check and stores a PENDING generation, then
 * returns at once. The checks run cheapest first and each one stops the
 * request before the next, so a rejected request never reaches Polar's
 * subscription lookup or the daily quota it shouldn't use. The work itself is
 * `runGeneration`, which the caller starts after responding.
 */
export async function enqueueGeneration(
  input: GenerationInput,
  orgId: string,
  deps: EnqueueDeps,
) {
  // First, so a flood of requests doesn't reach Polar or the database.
  if (!(await consumeRateLimit(RATE_LIMITS.generationRequests, orgId))) {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "Too many requests. Please wait a minute and retry",
    });
  }

  let isSubscribed: boolean;

  try {
    isSubscribed = await deps.hasActiveSubscription(orgId);
  } catch (err) {
    Sentry.captureException(err, {
      tags: { area: "generation-subscription-check" },
    });
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "Could not verify your subscription. Please retry",
    });
  }

  if (!isSubscribed) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: SUBSCRIPTION_REQUIRED,
    });
  }

  const voice = await prisma.voice.findUnique({
    where: {
      id: input.voiceId,
      OR: [{ variant: "SYSTEM" }, { variant: "CUSTOM", orgId }],
    },
    select: {
      id: true,
      name: true,
      r2ObjectKey: true,
    },
  });

  if (!voice) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Voice not found",
    });
  }

  if (!voice.r2ObjectKey) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "Voice audio not available",
    });
  }

  // Last check before the work is accepted, so rejected requests don't use up
  // quota.
  const withinDailyQuota = await consumeRateLimit(
    RATE_LIMITS.generationCharacters,
    orgId,
    input.text.length,
  );

  if (!withinDailyQuota) {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "Daily character limit reached. Please try again later",
    });
  }

  // After the organization's own quota, so one that is over it can't use
  // up the allowance everyone shares.
  const siteLimits = siteDailyLimits();
  const countedGenerations = await consumeRateLimit(
    siteLimits.generations,
    "all",
  );
  const countedCharacters =
    countedGenerations &&
    (await consumeRateLimit(siteLimits.characters, "all", input.text.length));

  if (!countedCharacters) {
    // Give back what this request already counted.
    await refundRateLimit(
      RATE_LIMITS.generationCharacters,
      orgId,
      input.text.length,
    );
    if (countedGenerations) {
      await refundRateLimit(siteLimits.generations, "all");
    }

    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message:
        "The site has reached its daily generation limit. Please try again tomorrow",
    });
  }

  try {
    const generation = await prisma.generation.create({
      data: {
        orgId,
        text: input.text,
        voiceName: voice.name,
        voiceId: voice.id,
        temperature: input.temperature,
        topP: input.topP,
        topK: input.topK,
        repetitionPenalty: input.repetitionPenalty,
        status: "PENDING",
      },
      select: { id: true },
    });

    return { id: generation.id };
  } catch (err) {
    Sentry.captureException(err, { tags: { area: "generation-enqueue" } });
    await refundGenerationQuota(orgId, input.text.length);

    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Could not start the generation. Please try again",
    });
  }
}

/** Gives back the daily allowances one generation counted. */
async function refundGenerationQuota(orgId: string, characters: number) {
  const siteLimits = siteDailyLimits();
  await Promise.all([
    refundRateLimit(RATE_LIMITS.generationCharacters, orgId, characters),
    refundRateLimit(siteLimits.generations, "all"),
    refundRateLimit(siteLimits.characters, "all", characters),
  ]);
}

/**
 * Ends a generation that hasn't finished, and gives its quota back. Only the
 * call that actually changes the row refunds, so a late worker and the sweep
 * can't both refund the same one.
 */
export async function failGeneration(id: string, error: string) {
  const { count } = await prisma.generation.updateMany({
    where: { id, status: { in: ["PENDING", "PROCESSING"] } },
    data: { status: "FAILED", error, completedAt: new Date() },
  });

  if (count === 0) return false;

  const generation = await prisma.generation.findUnique({
    where: { id },
    select: { orgId: true, text: true },
  });
  if (generation) {
    await refundGenerationQuota(generation.orgId, generation.text.length);
  }
  return true;
}

/**
 * Does the work for an accepted generation. Safe to call twice: only the call
 * that moves it from PENDING does anything. Never throws; a failure is stored
 * on the generation for the user to see.
 */
export async function runGeneration(id: string, deps: RunDeps) {
  const claimed = await prisma.generation.updateMany({
    where: { id, status: "PENDING" },
    data: { status: "PROCESSING", startedAt: new Date() },
  });
  if (claimed.count === 0) return;

  let stage: "audio" | "store" = "audio";

  try {
    const generation = await prisma.generation.findUniqueOrThrow({
      where: { id },
      select: {
        orgId: true,
        text: true,
        temperature: true,
        topP: true,
        topK: true,
        repetitionPenalty: true,
        voice: { select: { r2ObjectKey: true } },
      },
    });

    const voiceKey = generation.voice?.r2ObjectKey;
    if (!voiceKey) {
      await failGeneration(id, FAILED_VOICE);
      return;
    }

    const audio = await deps.generateAudio({
      prompt: generation.text,
      voiceKey,
      temperature: generation.temperature,
      topP: generation.topP,
      topK: generation.topK,
      repetitionPenalty: generation.repetitionPenalty,
    });

    if (!audio) {
      await failGeneration(id, FAILED_AUDIO);
      return;
    }

    stage = "store";
    const r2ObjectKey = `generations/orgs/${generation.orgId}/${id}`;
    await deps.uploadAudio({ buffer: Buffer.from(audio), key: r2ObjectKey });

    // Only the worker that still owns it completes it, so a generation the
    // sweep already failed (and refunded) isn't also billed.
    const completed = await prisma.generation.updateMany({
      where: { id, status: "PROCESSING" },
      data: { status: "COMPLETED", r2ObjectKey, completedAt: new Date() },
    });
    if (completed.count === 0) return;

    deps.recordUsage({
      generationId: id,
      orgId: generation.orgId,
      characters: generation.text.length,
      occurredAt: new Date(),
    });
  } catch (err) {
    Sentry.captureException(err, {
      tags: {
        area: stage === "store" ? "generation-storage" : "generation-run",
      },
      extra: { generationId: id },
    });
    await failGeneration(
      id,
      stage === "store" ? FAILED_STORE : FAILED_AUDIO,
    ).catch((failError) =>
      Sentry.captureException(failError, {
        tags: { area: "generation-run" },
        extra: { generationId: id },
      }),
    );
  }
}

/**
 * Fails generations that never finished, such as when the server stopped
 * mid-run. Run on a schedule. Returns how many it ended.
 */
export async function failStuckGenerations(
  maxAgeMinutes = GENERATION_TIMEOUT_MINUTES,
) {
  const cutoff = new Date(Date.now() - maxAgeMinutes * 60_000);

  const stuck = await prisma.generation.findMany({
    where: {
      OR: [
        { status: "PROCESSING", startedAt: { lt: cutoff } },
        { status: "PENDING", createdAt: { lt: cutoff } },
      ],
    },
    select: { id: true },
    take: 200,
  });

  let failed = 0;
  for (const { id } of stuck) {
    if (await failGeneration(id, FAILED_TIMEOUT)) failed++;
  }
  return failed;
}
