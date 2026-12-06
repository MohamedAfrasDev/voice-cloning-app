import type { auth } from "@/lib/auth/server";
import { getMemberRoles } from "@/lib/auth/membership";
import { isOrgAdmin } from "@/lib/auth/roles";
import { maskInternalError } from "@/lib/trpc-error";
import { recordAudit, clientIp, type AuditInput } from "@/lib/audit";
import * as Sentry from "@sentry/nextjs";
import { initTRPC, TRPCError } from "@trpc/server";
import { cache } from "react";
import superjson from "superjson";

type Session = Awaited<ReturnType<typeof auth.api.getSession>>;

export type TRPCContext = {
  /** The signed-in session, or null. Tests supply their own. */
  getSession: () => Promise<Session>;
  /** The caller's address, for the audit log. Tests may leave it out. */
  getIp?: () => Promise<string | null>;
};

// Loaded when a request needs it, so tests of the procedures below don't
// start the auth server.
async function getRequestSession() {
  const [{ auth }, { headers }] = await Promise.all([
    import("@/lib/auth/server"),
    import("next/headers"),
  ]);
  return auth.api.getSession({ headers: await headers() });
}

async function getRequestIp() {
  const { headers } = await import("next/headers");
  return clientIp(await headers());
}

export const createTRPCContext = cache(async (): Promise<TRPCContext> => {
  /**
   * @see: https://trpc.io/docs/server/context
   */
  return { getSession: getRequestSession, getIp: getRequestIp };
});

// Avoid exporting the entire t-object
// since it's not very descriptive.
// For instance, the use of a t variable
// is common in i18n libraries.
const t = initTRPC.context<TRPCContext>().create({
  /**
   * @see https://trpc.io/docs/server/data-transformers
   */
  transformer: superjson,
  errorFormatter: ({ shape, error }) => maskInternalError(shape, error),
});

// Base router and procedure helpers
export const createTRPCRouter = t.router;
export const createCallerFactory = t.createCallerFactory;
export const baseProcedure = t.procedure;

export const authProcedure = t.procedure.use(async ({ ctx, next }) => {
  const session = await ctx.getSession();

  if (!session) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }

  Sentry.setUser({ id: session.user.id });

  return next({
    ctx: {
      session: session.session,
      user: session.user,
      userId: session.user.id,
      orgId: session.session.activeOrganizationId ?? null,
    },
  });
});

export const orgProcedure = authProcedure.use(async ({ ctx, next }) => {
  if (!ctx.orgId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "An active organization is required",
    });
  }

  // The session keeps its active organization after the user is removed.
  const roles = await getMemberRoles(ctx.userId, ctx.orgId);

  if (!roles) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You are not a member of this organization",
    });
  }

  const { orgId, userId } = ctx;

  return next({
    ctx: {
      ...ctx,
      orgId,
      roles,
      /** Records an action in this workspace's log. Never throws. */
      audit: async (
        event: Pick<
          AuditInput,
          "action" | "targetType" | "targetId" | "metadata"
        >,
      ) =>
        recordAudit({
          ...event,
          orgId,
          actorUserId: userId,
          ip: await ctx.getIp?.().catch(() => null),
        }),
    },
  });
});

// For actions that affect the whole organization: billing, shared data.
export const orgAdminProcedure = orgProcedure.use(async ({ ctx, next }) => {
  if (!isOrgAdmin(ctx.roles)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only organization owners and admins can do this",
    });
  }

  return next();
});
