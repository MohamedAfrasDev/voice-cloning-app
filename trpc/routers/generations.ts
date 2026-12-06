import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/db/prisma";
import { createTRPCRouter, orgAdminProcedure, orgProcedure } from "../init";
import { isOrgAdmin } from "@/lib/auth/roles";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { chatterbox } from "@/lib/chatterbox-client";
import { deleteAudio, uploadAudio } from "@/lib/r2";
import { AUDIT_ACTIONS } from "@/lib/audit";
import { recordUsage } from "@/lib/usage-events";
import { after } from "next/server";
import { hasActiveSubscription } from "@/lib/billing";
import { enqueueGeneration, runGeneration } from "@/lib/generation-service";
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
      await ctx.audit({
        action: AUDIT_ACTIONS.generationDeleted,
        targetType: "generation",
        targetId: generation.id,
      });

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
      // Accepts the request and answers at once; the speech is made after.
      const { id } = await enqueueGeneration(input, ctx.orgId, {
        hasActiveSubscription,
      });

      after(() =>
        runGeneration(id, {
          async generateAudio(params) {
            const { data, error } = await chatterbox.POST("/generate", {
              body: {
                prompt: params.prompt,
                voice_key: params.voiceKey,
                temperature: params.temperature,
                top_p: params.topP,
                top_k: params.topK,
                repetition_penalty: params.repetitionPenalty,
                norm_loudness: true,
              },
              parseAs: "arrayBuffer",
            });

            return !error && data instanceof ArrayBuffer ? data : null;
          },
          uploadAudio,
          // Already after the response, so a slow Polar delays nothing.
          recordUsage: (usage) => void recordUsage(usage),
        }),
      );

      return { id };
    }),
});
