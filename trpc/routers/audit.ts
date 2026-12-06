import { z } from "zod";
import { AUDIT_ACTION_VALUES } from "@/lib/audit-actions";
import { listAuditEvents } from "@/lib/audit-read";
import { createTRPCRouter, orgAdminProcedure } from "../init";

export const auditRouter = createTRPCRouter({
  // Owners and admins only; always the active workspace's own events.
  list: orgAdminProcedure
    .input(
      z.object({
        action: z.enum(AUDIT_ACTION_VALUES as [string, ...string[]]).optional(),
        cursor: z.string().max(64).optional(),
      }),
    )
    .query(({ ctx, input }) =>
      listAuditEvents(ctx.orgId, {
        action: input.action as
          (typeof AUDIT_ACTION_VALUES)[number] | undefined,
        cursor: input.cursor,
      }),
    ),
});
