import { errors } from "@polar-sh/sdk/2026-10";
import { prisma } from "@/lib/db/prisma";
import { polar } from "@/lib/polar";
import { deleteOrgPrefix } from "@/lib/r2";
import { retryPendingUsageEvents } from "@/lib/usage-events";

const FILE_AREAS = ["voices", "generations", "uploads"] as const;

/**
 * Removes what lives outside the database for an organization: its last
 * billable usage, its billing customer and its stored audio. Rows go with the
 * organization itself, through the foreign keys. Throws on any failure, so the
 * organization is kept and the deletion can be retried; every step is safe to
 * repeat.
 */
export async function deleteOrganizationExternalData(orgId: string) {
  // Usage that never reached billing is sent before the customer is removed.
  const { failed, lastError } = await retryPendingUsageEvents({ orgId });

  if (failed > 0) {
    throw new Error("Could not send the last usage to billing", {
      cause: lastError,
    });
  }

  try {
    // Cancels the subscription and anonymizes the customer.
    await polar.customers.deleteExternal(orgId, { anonymize: true });
  } catch (err) {
    // An organization that never subscribed has no billing customer.
    if (!(err instanceof errors.ResourceNotFound)) throw err;
  }

  for (const area of FILE_AREAS) {
    await deleteOrgPrefix(`${area}/orgs/${orgId}/`);
  }

  await prisma.rateLimitBucket.deleteMany({
    where: { key: { endsWith: `:${orgId}` } },
  });
}
