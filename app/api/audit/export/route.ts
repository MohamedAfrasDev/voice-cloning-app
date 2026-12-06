import { getOrgAccess } from "@/lib/auth/org-access";
import { isOrgAdmin } from "@/lib/auth/roles";
import { auditToCsv } from "@/lib/audit-csv";
import { listAuditEvents } from "@/lib/audit-read";

// Plenty for a year of a small workspace; the page is for browsing, this is
// for keeping a copy.
const MAX_ROWS = 5000;

export async function GET() {
  const access = await getOrgAccess();
  if (access.error) return access.error;

  if (!isOrgAdmin(access.roles)) {
    return Response.json(
      { error: "Only organization owners and admins can do this" },
      { status: 403 },
    );
  }

  const { items } = await listAuditEvents(access.orgId, { limit: MAX_ROWS });

  return new Response(auditToCsv(items), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="activity.csv"',
      "cache-control": "no-store",
    },
  });
}
