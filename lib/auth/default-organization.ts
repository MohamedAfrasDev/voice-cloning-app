import { prisma } from "@/lib/db/prisma";

/**
 * The workspace to open for a new session, when there is no choice to make:
 * the user's only one. With none or several, the person picks, so this is null.
 */
export async function onlyOrganizationId(userId: string) {
  // Two rows are enough to tell "one" from "several".
  const memberships = await prisma.member.findMany({
    where: { userId },
    select: { organizationId: true },
    take: 2,
  });

  return memberships.length === 1 ? memberships[0].organizationId : null;
}
