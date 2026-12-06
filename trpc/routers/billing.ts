import { errors } from "@polar-sh/sdk/2026-10";
import { createTRPCRouter, orgAdminProcedure, orgProcedure } from "../init";
import { isOrgAdmin } from "@/lib/auth/roles";
import { polar } from "@/lib/polar";
import {
  emailBilledToOtherWorkspace,
  hasActiveSubscription,
} from "@/lib/billing";
import { env } from "@/lib/env";
import { TRPCError } from "@trpc/server";

export const billingRouter = createTRPCRouter({
  createCheckout: orgAdminProcedure.mutation(async ({ ctx }) => {
    // Never start a second checkout for a workspace that is already paying.
    if (await hasActiveSubscription(ctx.orgId)) {
      throw new TRPCError({
        code: "CONFLICT",
        message:
          "This workspace already has an active subscription. Use Manage billing to change it.",
      });
    }

    // Polar keeps one customer per email, so say so instead of letting its
    // checkout page fail with "already subscribed".
    if (await emailBilledToOtherWorkspace(ctx.user.email, ctx.orgId)) {
      throw new TRPCError({
        code: "CONFLICT",
        message:
          "This email is already billed under another workspace. Subscribe from that workspace, or use a different account email.",
      });
    }

    let result;
    try {
      result = await polar.checkouts.create({
        products: [env.POLAR_PRODUCT_ID],
        external_customer_id: ctx.orgId,
        success_url: env.APP_URL,
      });
    } catch (err) {
      // Polar rejects a checkout when this customer or email is already
      // billed elsewhere (e.g. a subscription on another workspace). Turn
      // its client errors into a message the user can act on.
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

    return { checkoutUrl: result.url };
  }),
  createPortalSession: orgAdminProcedure.mutation(async ({ ctx }) => {
    const result = await polar.customerSessions.create({
      external_customer_id: ctx.orgId,
    });

    if (!result.customer_portal_url) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to create customer portal session",
      });
    }

    return { checkoutUrl: result.customer_portal_url };
  }),

  getStatus: orgProcedure.query(async ({ ctx }) => {
    const canManageBilling = isOrgAdmin(ctx.roles);

    try {
      const customerState = await polar.customers.getStateExternal(ctx.orgId);

      const hasActiveSubscription =
        (customerState.active_subscriptions ?? []).length > 0;

      let estimatedCostCents = 0;

      for (const sub of customerState.active_subscriptions ?? []) {
        for (const meter of sub.meters ?? []) {
          estimatedCostCents += meter.amount ?? 0;
        }
      }

      return {
        hasActiveSubscription,
        customerId: customerState.id,
        estimatedCostCents,
        canManageBilling,
      };
    } catch (err) {
      // An org that never checked out has no Polar customer yet.
      if (!(err instanceof errors.ResourceNotFound)) throw err;

      return {
        hasActiveSubscription: false,
        customerId: null,
        estimatedCostCents: 0,
        canManageBilling,
      };
    }
  }),
});
