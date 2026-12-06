/**
 * Polar allows one customer per email. A customer that exists under another
 * workspace's id would make a checkout here fail with "already subscribed".
 */
export function isBilledToOtherWorkspace(
  customers: { external_id?: string | null }[],
  orgId: string,
) {
  return customers.some((c) => !!c.external_id && c.external_id !== orgId);
}
