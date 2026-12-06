import { errors, type Polar } from "@polar-sh/sdk/2026-10";
import { TRPCError } from "@trpc/server";
import { isBilledToOtherWorkspace } from "./billing-customers";

// Billing logic that takes its Polar client as an argument, so tests can pass
// a fake. It imports nothing that reads the environment. `lib/billing.ts`
// wires in the real client.

export type BillingClient = {
  customers: Pick<Polar["customers"], "list" | "getStateExternal">;
};

export type CheckoutClient = BillingClient & {
  checkouts: Pick<Polar["checkouts"], "create">;
};

/**
 * Throws when Polar can't be reached, so callers fail closed: never run paid
 * work on an unverified subscription.
 */
export async function hasActiveSubscription(
  client: BillingClient,
  orgId: string,
) {
  try {
    const state = await client.customers.getStateExternal(orgId);
    return (state.active_subscriptions ?? []).length > 0;
  } catch (err) {
    // An org that never checked out has no Polar customer yet.
    if (err instanceof errors.ResourceNotFound) return false;
    throw err;
  }
}

/** False when Polar can't be reached: the checkout then reports its own error. */
export async function emailBilledToOtherWorkspace(
  client: BillingClient,
  email: string,
  orgId: string,
) {
  try {
    const { items } = await client.customers.list({ email, limit: 10 });
    return isBilledToOtherWorkspace(items, orgId);
  } catch {
    return false;
  }
}

/** What the usage page shows. An org that never checked out has no customer. */
export async function getBillingStatus(client: BillingClient, orgId: string) {
  try {
    const customerState = await client.customers.getStateExternal(orgId);
    const subscriptions = customerState.active_subscriptions ?? [];

    let estimatedCostCents = 0;
    for (const sub of subscriptions) {
      for (const meter of sub.meters ?? []) {
        estimatedCostCents += meter.amount ?? 0;
      }
    }

    return {
      hasActiveSubscription: subscriptions.length > 0,
      customerId: customerState.id as string | null,
      estimatedCostCents,
    };
  } catch (err) {
    if (!(err instanceof errors.ResourceNotFound)) throw err;

    return {
      hasActiveSubscription: false,
      customerId: null,
      estimatedCostCents: 0,
    };
  }
}

/** Starts a checkout for a workspace, or explains why it can't be started. */
export async function createCheckoutUrl(
  client: CheckoutClient,
  {
    orgId,
    email,
    productId,
    successUrl,
  }: { orgId: string; email: string; productId: string; successUrl: string },
) {
  // Never start a second checkout for a workspace that is already paying.
  if (await hasActiveSubscription(client, orgId)) {
    throw new TRPCError({
      code: "CONFLICT",
      message:
        "This workspace already has an active subscription. Use Manage billing to change it.",
    });
  }

  // Polar keeps one customer per email, so say so instead of letting its
  // checkout page fail with "already subscribed".
  if (await emailBilledToOtherWorkspace(client, email, orgId)) {
    throw new TRPCError({
      code: "CONFLICT",
      message:
        "This email is already billed under another workspace. Subscribe from that workspace, or use a different account email.",
    });
  }

  let result;
  try {
    result = await client.checkouts.create({
      products: [productId],
      external_customer_id: orgId,
      success_url: successUrl,
    });
  } catch (err) {
    // Polar rejects a checkout when this customer or email is already billed
    // elsewhere. Turn its client errors into a message the user can act on.
    const status = (err as { statusCode?: number } | null)?.statusCode;
    if (typeof status === "number" && status >= 400 && status < 500) {
      throw new TRPCError({
        code: "CONFLICT",
        message:
          "Billing could not start for this workspace. Your account may already have a subscription on another workspace; check there or contact support.",
        cause: err,
      });
    }
    throw err;
  }

  if (!result.url) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to create checkout session",
    });
  }

  return result.url;
}
