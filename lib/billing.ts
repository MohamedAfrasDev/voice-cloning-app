import { errors } from "@polar-sh/sdk/2026-10";
import { isBilledToOtherWorkspace } from "./billing-customers";
import { polar } from "./polar";

/**
 * Throws when Polar can't be reached, so callers fail closed: never run paid
 * work on an unverified subscription.
 */
export async function hasActiveSubscription(orgId: string) {
  try {
    const state = await polar.customers.getStateExternal(orgId);
    return (state.active_subscriptions ?? []).length > 0;
  } catch (err) {
    // An org that never checked out has no Polar customer yet.
    if (err instanceof errors.ResourceNotFound) return false;
    throw err;
  }
}

/** False when Polar can't be reached: the checkout then reports its own error. */
export async function emailBilledToOtherWorkspace(
  email: string,
  orgId: string,
) {
  try {
    const { items } = await polar.customers.list({ email, limit: 10 });
    return isBilledToOtherWorkspace(items, orgId);
  } catch {
    return false;
  }
}
