import { TRPCError } from "@trpc/server";
import type { Polar } from "@polar-sh/sdk/2026-10";
import { createTRPCRouter, orgAdminProcedure, orgProcedure } from "../init";
import { isOrgAdmin } from "@/lib/auth/roles";
import {
  createCheckoutUrl,
  getBillingStatus,
  type CheckoutClient,
} from "@/lib/billing-core";
import { polar } from "@/lib/polar";
import { AUDIT_ACTIONS } from "@/lib/audit";
import { env } from "@/lib/env";

export interface BillingRouterDeps {
  polar: CheckoutClient & {
    customerSessions: Pick<Polar["customerSessions"], "create">;
  };
  productId: string;
  successUrl: string;
}

/** Takes its dependencies as arguments so tests can use a fake Polar. */
export function createBillingRouter({
  polar,
  productId,
  successUrl,
}: BillingRouterDeps) {
  return createTRPCRouter({
    createCheckout: orgAdminProcedure.mutation(async ({ ctx }) => {
      const checkoutUrl = await createCheckoutUrl(polar, {
        orgId: ctx.orgId,
        email: ctx.user.email,
        productId,
        successUrl,
      });

      await ctx.audit({ action: AUDIT_ACTIONS.checkoutStarted });

      return { checkoutUrl };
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

      await ctx.audit({ action: AUDIT_ACTIONS.portalOpened });

      return { checkoutUrl: result.customer_portal_url };
    }),

    getStatus: orgProcedure.query(async ({ ctx }) => ({
      ...(await getBillingStatus(polar, ctx.orgId)),
      canManageBilling: isOrgAdmin(ctx.roles),
    })),
  });
}

export const billingRouter = createBillingRouter({
  polar,
  productId: env.POLAR_PRODUCT_ID,
  successUrl: env.APP_URL,
});
