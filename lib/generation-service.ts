import * as Sentry from "@sentry/nextjs";
import { TRPCError } from "@trpc/server";
import { SUBSCRIPTION_REQUIRED } from "@/app/(dashboard)/features/billing/lib/error-codes";
import { prisma } from "@/lib/db/prisma";
import { RATE_LIMITS } from "@/lib/limits";
import { consumeRateLimit } from "@/lib/rate-limit";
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

/**
 * What the service needs from outside the app: the subscription check, the
 * speech model, audio storage and usage reporting. Tests pass fakes; the
 * database and rate limits are always real.
 */
export interface GenerationDeps {
  hasActiveSubscription(orgId: string): Promise<boolean>;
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
 * Creates one generation. The checks run cheapest first and each one stops
 * the request before the next, so a rejected request never reaches Polar's
 * subscription lookup, the GPU, or the daily quota it shouldn't use.
 */
export async function createGeneration(
  input: GenerationInput,
  orgId: string,
  deps: GenerationDeps,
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

  // Last check before GPU work, so rejected requests don't use up quota.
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
  const withinSiteCap =
    (await consumeRateLimit(siteLimits.generations, "all")) &&
    (await consumeRateLimit(siteLimits.characters, "all", input.text.length));

  if (!withinSiteCap) {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message:
        "The site has reached its daily generation limit. Please try again tomorrow",
    });
  }

  const audio = await deps.generateAudio({
    prompt: input.text,
    voiceKey: voice.r2ObjectKey,
    temperature: input.temperature,
    topP: input.topP,
    topK: input.topK,
    repetitionPenalty: input.repetitionPenalty,
  });

  if (!audio) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to generate audio",
    });
  }

  const buffer = Buffer.from(audio);
  let generationId: string | null = null;
  let r2ObjectKey: string | null = null;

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
      },
      select: {
        id: true,
      },
    });

    generationId = generation.id;
    r2ObjectKey = `generations/orgs/${orgId}/${generation.id}`;

    await deps.uploadAudio({ buffer, key: r2ObjectKey });

    await prisma.generation.update({
      where: {
        id: generation.id,
      },
      data: {
        r2ObjectKey,
      },
    });
  } catch (err) {
    Sentry.captureException(err, {
      tags: { area: "generation-storage" },
      extra: { generationId },
    });
    if (generationId) {
      await prisma.generation
        .delete({
          where: {
            id: generationId,
          },
        })
        .catch(() => {});
    }

    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to store generated audio",
    });
  }

  deps.recordUsage({
    generationId,
    orgId,
    characters: input.text.length,
    occurredAt: new Date(),
  });

  return {
    id: generationId,
  };
}
