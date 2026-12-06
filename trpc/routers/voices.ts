import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/db/prisma";
import { createTRPCRouter, orgAdminProcedure, orgProcedure } from "../init";
import { isOrgAdmin } from "@/lib/auth/roles";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { deleteAudio } from "@/lib/r2";
import { AUDIT_ACTIONS } from "@/lib/audit";
export const voiceRouter = createTRPCRouter({
  getAll: orgProcedure
    .input(
      z.object({ query: z.string().trim().max(200).optional() }).optional(),
    )
    .query(async ({ ctx, input }) => {
      const searchFilter = input?.query
        ? {
            OR: [
              {
                name: { contains: input.query, mode: "insensitive" as const },
              },
              {
                description: {
                  contains: input.query,
                  mode: "insensitive" as const,
                },
              },
            ],
          }
        : {};

      const voiceSelect = {
        id: true,
        name: true,
        description: true,
        category: true,
        language: true,
        variant: true,
      } as const;

      const [custom, system] = await Promise.all([
        prisma.voice.findMany({
          where: {
            variant: "CUSTOM",
            orgId: ctx.orgId,
            ...searchFilter,
          },
          orderBy: { createdAt: "desc" },
          select: voiceSelect,
        }),
        prisma.voice.findMany({
          where: {
            variant: "SYSTEM",
            ...searchFilter,
          },
          orderBy: { name: "asc" },
          select: voiceSelect,
        }),
      ]);

      const canDelete = isOrgAdmin(ctx.roles);

      return {
        custom: custom.map((voice) => ({ ...voice, canDelete })),
        system: system.map((voice) => ({ ...voice, canDelete: false })),
      };
    }),

  delete: orgAdminProcedure
    .input(z.object({ id: z.string().max(64) }))
    .mutation(async ({ ctx, input }) => {
      const voice = await prisma.voice.findFirst({
        where: { id: input.id, variant: "CUSTOM", orgId: ctx.orgId },
        select: { id: true, r2ObjectKey: true },
      });

      if (!voice) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Voice not found" });
      }

      await prisma.voice.delete({ where: { id: voice.id } });
      await ctx.audit({
        action: AUDIT_ACTIONS.voiceDeleted,
        targetType: "voice",
        targetId: voice.id,
      });

      if (voice.r2ObjectKey) {
        // Best-effort cleanup: the DB row is already gone.
        await deleteAudio(voice.r2ObjectKey).catch((err) =>
          Sentry.captureException(err, {
            tags: { area: "voice-delete-r2" },
          }),
        );
      }

      return { success: true };
    }),
});
