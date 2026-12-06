import { Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import PageHeader from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { auth } from "@/lib/auth/server";
import { getMemberRoles } from "@/lib/auth/membership";
import { isOrgAdmin } from "@/lib/auth/roles";
import { ActivityView } from "./activity-view";

export const metadata: Metadata = { title: "Activity" };

export default function ActivityPage() {
  return (
    <>
      <PageHeader title="Activity" />
      <Suspense
        fallback={
          <div className="mx-auto w-full max-w-3xl p-4 lg:p-6">
            <Skeleton className="h-64 w-full" />
          </div>
        }
      >
        <AdminOnly />
      </Suspense>
    </>
  );
}

// Members never see this page; the data is refused for them as well.
async function AdminOnly() {
  const session = await auth.api.getSession({ headers: await headers() });
  const orgId = session?.session.activeOrganizationId;
  const roles =
    session && orgId ? await getMemberRoles(session.user.id, orgId) : null;

  if (!roles || !isOrgAdmin(roles)) notFound();

  return <ActivityView />;
}
