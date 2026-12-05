import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { organization } from "better-auth/plugins";
import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/db/prisma";
import { planAccountDeletion } from "@/lib/data-deletion";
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

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: { enabled: true },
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
      },
    }),
    nextCookies(),
  ],
});
