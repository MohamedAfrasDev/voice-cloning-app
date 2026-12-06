import { createTRPCRouter, orgAdminProcedure, orgProcedure } from "../init";
import { isOrgAdmin } from "@/lib/auth/roles";
import { polar } from "@/lib/polar";
import { createCheckoutUrl, getBillingStatus } from "@/lib/billing";
import { env } from "@/lib/env";
import { TRPCError } from "@trpc/server";

export const billingRouter = createTRPCRouter({
  createCheckout: orgAdminProcedure.mutation(async ({ ctx }) => {
    const checkoutUrl = await createCheckoutUrl({
      orgId: ctx.orgId,
      email: ctx.user.email,
      productId: env.POLAR_PRODUCT_ID,
      successUrl: env.APP_URL,
    });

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

    return { checkoutUrl: result.customer_portal_url };
  }),

  getStatus: orgProcedure.query(async ({ ctx }) => ({
    ...(await getBillingStatus(ctx.orgId)),
    canManageBilling: isOrgAdmin(ctx.roles),
  })),
});
