import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/db/prisma";
import { createTRPCRouter, orgAdminProcedure, orgProcedure } from "../init";
import { isOrgAdmin } from "@/lib/auth/roles";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { chatterbox } from "@/lib/chatterbox-client";
import { deleteAudio, uploadAudio } from "@/lib/r2";
import { recordUsage } from "@/lib/usage-events";
import { after } from "next/server";
import { hasActiveSubscription } from "@/lib/billing";
import { consumeRateLimit } from "@/lib/rate-limit";
import { RATE_LIMITS } from "@/lib/limits";
import { siteDailyLimits } from "@/lib/site-limits";
import { SUBSCRIPTION_REQUIRED } from "@/app/(dashboard)/features/billing/lib/error-codes";
export const generationsRouter = createTRPCRouter({
  getById: orgProcedure
    .input(z.object({ id: z.string().max(64) }))
    .query(async ({ input, ctx }) => {
      const generation = await prisma.generation.findUnique({
        where: { id: input.id, orgId: ctx.orgId },
        omit: {
          orgId: true,
          r2ObjectKey: true,
        },
      });

      if (!generation) {
        throw new TRPCError({ code: "NOT_FOUND" });
      }

      return {
        ...generation,
        audioUrl: `/api/audio/${generation.id}`,
        canDelete: isOrgAdmin(ctx.roles),
      };
    }),

  getAll: orgProcedure.query(async ({ ctx }) => {
    const generation = await prisma.generation.findMany({
      where: { orgId: ctx.orgId },
      orderBy: { createdAt: "desc" },
      omit: {
        orgId: true,
        r2ObjectKey: true,
      },
    });

    const canDelete = isOrgAdmin(ctx.roles);

    return generation.map((g) => ({ ...g, canDelete }));
  }),

  delete: orgAdminProcedure
    .input(z.object({ id: z.string().max(64) }))
    .mutation(async ({ ctx, input }) => {
      const generation = await prisma.generation.findFirst({
        where: { id: input.id, orgId: ctx.orgId },
        select: { id: true, r2ObjectKey: true },
      });

      if (!generation) {
        throw new TRPCError({ code: "NOT_FOUND" });
      }

      await prisma.generation.delete({ where: { id: generation.id } });

      if (generation.r2ObjectKey) {
        // Best-effort cleanup: the DB row is already gone.
        await deleteAudio(generation.r2ObjectKey).catch((err) =>
          Sentry.captureException(err, {
            tags: { area: "generation-delete-r2" },
          }),
        );
      }

      return { success: true };
    }),

  create: orgProcedure
    .input(
      z.object({
        text: z.string().min(1).max(5000),
        voiceId: z.string().min(1).max(64),
        temperature: z.number().min(0).max(2).default(0.8),
        topP: z.number().min(0).max(1).default(0.95),
        topK: z.number().int().min(1).max(10000).default(1000),
        repetitionPenalty: z.number().min(1).max(2).default(1.2),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      // First, so a flood of requests doesn't reach Polar or the database.
      if (
        !(await consumeRateLimit(RATE_LIMITS.generationRequests, ctx.orgId))
      ) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: "Too many requests. Please wait a minute and retry",
        });
      }

      let isSubscribed: boolean;

      try {
        isSubscribed = await hasActiveSubscription(ctx.orgId);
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
          OR: [{ variant: "SYSTEM" }, { variant: "CUSTOM", orgId: ctx.orgId }],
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
        ctx.orgId,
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
        (await consumeRateLimit(
          siteLimits.characters,
          "all",
          input.text.length,
        ));

      if (!withinSiteCap) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message:
            "The site has reached its daily generation limit. Please try again tomorrow",
        });
      }

      const { data, error } = await chatterbox.POST("/generate", {
        body: {
          prompt: input.text,
          voice_key: voice.r2ObjectKey,
          temperature: input.temperature,
          top_p: input.topP,
          top_k: input.topK,
          repetition_penalty: input.repetitionPenalty,
          norm_loudness: true,
        },
        parseAs: "arrayBuffer",
      });

      if (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to generate audio",
        });
      }

      if (!(data instanceof ArrayBuffer)) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Invalid audio response",
        });
      }

      const buffer = Buffer.from(data);
      let generationId: string | null = null;
      let r2ObjectKey: string | null = null;

      try {
        const generation = await prisma.generation.create({
          data: {
            orgId: ctx.orgId,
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
        r2ObjectKey = `generations/orgs/${ctx.orgId}/${generation.id}`;

        await uploadAudio({ buffer, key: r2ObjectKey });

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

      if (!generationId || !r2ObjectKey) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to store generated audio",
        });
      }

      const usage = {
        generationId,
        orgId: ctx.orgId,
        characters: input.text.length,
        occurredAt: new Date(),
      };
      // Runs after the response, so a slow or failing Polar doesn't delay it.
      after(() => recordUsage(usage));

      return {
        id: generationId,
      };
    }),
});
