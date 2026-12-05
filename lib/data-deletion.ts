import { prisma } from "@/lib/db/prisma";
import { isOrgOwner, parseRoles } from "@/lib/auth/roles";

export interface AccountDeletionPlan {
  /** Workspaces where the user is the only member: they go with the account. */
  deleteOrganizationIds: string[];
  /** Workspaces with other members where the user is the only owner. */
  blockedBy: { id: string; name: string }[];
}

/**
 * What deleting this user's account would do to their workspaces. Deleting the
 * account must never leave a workspace with members but no owner.
 */
export async function planAccountDeletion(
  userId: string,
): Promise<AccountDeletionPlan> {
  const memberships = await prisma.member.findMany({
    where: { userId },
    select: {
      organizationId: true,
      role: true,
      organization: { select: { name: true } },
    },
  });

  const plan: AccountDeletionPlan = { deleteOrganizationIds: [], blockedBy: [] };

  for (const { organizationId, role, organization } of memberships) {
    const others = await prisma.member.count({
      where: { organizationId, userId: { not: userId } },
    });

    if (others === 0) {
      plan.deleteOrganizationIds.push(organizationId);
      continue;
    }

    if (!isOrgOwner(parseRoles(role))) continue;

    const otherOwners = await prisma.member.count({
      where: {
        organizationId,
        userId: { not: userId },
        role: { contains: "owner" },
      },
    });

    if (otherOwners === 0) {
      plan.blockedBy.push({ id: organizationId, name: organization.name });
    }
  }

  return plan;
}
