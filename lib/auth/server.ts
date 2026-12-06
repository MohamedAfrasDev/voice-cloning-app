import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { after } from "next/server";
import { organization } from "better-auth/plugins";
import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/db/prisma";
import { authRateLimit } from "@/lib/auth/rate-limits";
import { AUDIT_ACTIONS, clientIp, recordAudit } from "@/lib/audit";
import { onlyOrganizationId } from "@/lib/auth/default-organization";
import { planAccountDeletion } from "@/lib/data-deletion";
import { isEmailConfigured, sendEmail, type Email } from "@/lib/email";
import { passwordResetEmail, verificationEmail } from "@/lib/email-templates";
import { MAX_ORGANIZATIONS_PER_USER } from "@/lib/limits";
import { deleteOrganizationExternalData } from "@/lib/org-cleanup";

/** Cleans up outside the database, or refuses with a message the user can act on. */
async function cleanUpOrganization(orgId: string) {
  try {
    await deleteOrganizationExternalData(orgId);
  } catch (err) {
    Sentry.captureException(err, { tags: { area: "organization-cleanup" } });

    throw new APIError("INTERNAL_SERVER_ERROR", {
      message: "Could not remove the workspace's data. Nothing was lost; please retry",
    });
  }
}

/**
 * Sends after the response is on its way, so how long delivery takes doesn't
 * reveal whether an address has an account. Outside a request there is no
 * response to get ahead of, so it waits instead.
 */
async function sendInBackground(email: Email) {
  const task = sendEmail(email).catch((err) => {
    // Also in the host's logs: the message carries the provider's status.
    console.error(`[email] ${err instanceof Error ? err.message : err}`);
    Sentry.captureException(err, { tags: { area: "email" } });
  });

  try {
    after(task);
  } catch {
    await task;
  }
}

/**
 * Records a workspace change made through Better Auth. The hooks don't say who
 * made the change, so the person is read from the request that triggered it;
 * outside a request there is nobody to name.
 */
async function auditMemberChange(event: {
  orgId: string;
  action: Parameters<typeof recordAudit>[0]["action"];
  targetType: string;
  targetId: string;
  metadata?: Record<string, string>;
}) {
  let actorUserId: string | null = null;
  let ip: string | null = null;

  try {
    const { headers } = await import("next/headers");
    const requestHeaders = await headers();
    actorUserId =
      (await auth.api.getSession({ headers: requestHeaders }))?.user.id ?? null;
    ip = clientIp(requestHeaders);
  } catch {
    // Not inside a request.
  }

  await recordAudit({ ...event, actorUserId, ip });
}

// Verification is enforced only when mail can actually be sent.
const emailEnabled = isEmailConfigured();

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: emailEnabled,
    // A reset link is a credential; signing out everywhere limits what a
    // stolen password could still do.
    revokeSessionsOnPasswordReset: true,
    ...(emailEnabled && {
      sendResetPassword: ({ user, url }) =>
        sendInBackground(passwordResetEmail(user.email, url)),
    }),
  },
  ...(emailEnabled && {
    emailVerification: {
      sendVerificationEmail: ({ user, url }) =>
        sendInBackground(verificationEmail(user.email, url)),
      sendOnSignUp: true,
      // Accounts made before verification existed get a link when they next
      // try to sign in, instead of being locked out.
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
    },
  }),
  databaseHooks: {
    session: {
      create: {
        // Someone with a single workspace goes straight into it. Anyone else
        // still sees the picker, and a failed lookup falls back to it too.
        before: async (session) => {
          if (session.activeOrganizationId) return;

          try {
            const activeOrganizationId = await onlyOrganizationId(
              session.userId,
            );
            if (activeOrganizationId) {
              return { data: { ...session, activeOrganizationId } };
            }
          } catch (err) {
            Sentry.captureException(err, { tags: { area: "default-workspace" } });
          }
        },
      },
    },
  },
  rateLimit: authRateLimit,
  user: {
    deleteUser: {
      enabled: true,
      // Runs before anything is removed, so a refusal leaves the account intact.
      beforeDelete: async (user) => {
        const plan = await planAccountDeletion(user.id);

        if (plan.blockedBy.length > 0) {
          const names = plan.blockedBy.map((o) => o.name).join(", ");

          throw new APIError("BAD_REQUEST", {
            message: `You are the only owner of ${names}. Make another member an owner, or delete the workspace, then try again`,
          });
        }

        // Workspaces where this user is the only member go with the account.
        for (const orgId of plan.deleteOrganizationIds) {
          await cleanUpOrganization(orgId);
          await prisma.organization.delete({ where: { id: orgId } });
        }
      },
    },
  },
  plugins: [
    organization({
      organizationLimit: MAX_ORGANIZATIONS_PER_USER,
      organizationHooks: {
        // Voices, generations and members go with the organization row.
        beforeDeleteOrganization: ({ organization }) =>
          cleanUpOrganization(organization.id),
        afterAddMember: ({ member, organization }) =>
          auditMemberChange({
            orgId: organization.id,
            action: AUDIT_ACTIONS.memberAdded,
            targetType: "user",
            targetId: member.userId,
            metadata: { role: member.role },
          }),
        afterRemoveMember: ({ member, organization }) =>
          auditMemberChange({
            orgId: organization.id,
            action: AUDIT_ACTIONS.memberRemoved,
            targetType: "user",
            targetId: member.userId,
          }),
        afterUpdateMemberRole: ({ member, previousRole, organization }) =>
          auditMemberChange({
            orgId: organization.id,
            action: AUDIT_ACTIONS.memberRoleChanged,
            targetType: "user",
            targetId: member.userId,
            metadata: { from: previousRole, to: member.role },
          }),
        afterCreateInvitation: ({ invitation, organization }) =>
          auditMemberChange({
            orgId: organization.id,
            action: AUDIT_ACTIONS.invitationCreated,
            targetType: "invitation",
            targetId: invitation.id,
            metadata: { role: invitation.role },
          }),
      },
    }),
    nextCookies(),
  ],
});
