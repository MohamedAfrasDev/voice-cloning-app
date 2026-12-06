import { Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { auth } from "@/lib/auth/server";
import { SignOutButton } from "@/app/auth/sign-out-button";
import { ThemePicker } from "@/components/theme/theme-picker";
import PageHeader from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { getMemberRoles } from "@/lib/auth/membership";
import { isOrgAdmin, isOrgOwner } from "@/lib/auth/roles";
import Link from "next/link";
import { DangerZone } from "./danger-zone";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" />
      <div className="mx-auto w-full max-w-2xl space-y-6 p-4 lg:p-6">
        <section
          aria-labelledby="account-heading"
          className="rounded-xl border bg-card"
        >
          <h2 id="account-heading" className="border-b p-4 font-semibold">
            Account
          </h2>
          <Suspense
            fallback={
              <div className="p-4">
                <Skeleton className="h-28 w-full" />
              </div>
            }
          >
            <AccountDetails />
          </Suspense>
        </section>

        <section
          aria-labelledby="appearance-heading"
          className="rounded-xl border bg-card"
        >
          <h2 id="appearance-heading" className="border-b p-4 font-semibold">
            Appearance
          </h2>
          <ThemePicker />
        </section>

        <Suspense fallback={null}>
          <ActivityLink />
        </Suspense>

        <section
          aria-labelledby="danger-heading"
          className="rounded-xl border border-destructive/30 bg-card"
        >
          <h2
            id="danger-heading"
            className="border-b border-destructive/30 p-4 font-semibold text-destructive"
          >
            Danger zone
          </h2>
          <Suspense
            fallback={
              <div className="p-4">
                <Skeleton className="h-16 w-full" />
              </div>
            }
          >
            <DangerZoneSection />
          </Suspense>
        </section>
      </div>
    </>
  );
}

// The dashboard layout guarantees a signed-in user with an active workspace.
async function AccountDetails() {
  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) return null;

  const organizations = await auth.api.listOrganizations({
    headers: requestHeaders,
  });
  const workspace = organizations.find(
    (o) => o.id === session.session.activeOrganizationId,
  );

  const rows = [
    { label: "Name", value: session.user.name },
    { label: "Email", value: session.user.email },
    { label: "Current workspace", value: workspace?.name },
  ];

  return (
    <>
      <dl className="divide-y">
        {rows.map(({ label, value }) => (
          <div key={label} className="grid gap-1 p-4 sm:grid-cols-3">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-sm font-medium break-words sm:col-span-2">
              {value || "Not set"}
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex justify-end border-t p-4">
        <SignOutButton />
      </div>
    </>
  );
}

// Only an owner may delete the workspace; anyone may delete their account.
async function DangerZoneSection() {
  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) return null;

  const orgId = session.session.activeOrganizationId;
  const roles = orgId ? await getMemberRoles(session.user.id, orgId) : null;
  let workspace: { id: string; name: string } | null = null;

  if (orgId && roles && isOrgOwner(roles)) {
    const organizations = await auth.api.listOrganizations({
      headers: requestHeaders,
    });
    const current = organizations.find((o) => o.id === orgId);
    if (current) workspace = { id: current.id, name: current.name };
  }

  return <DangerZone workspace={workspace} />;
}

// Owners and admins can review what changed in the workspace.
async function ActivityLink() {
  const session = await auth.api.getSession({ headers: await headers() });
  const orgId = session?.session.activeOrganizationId;
  const roles =
    session && orgId ? await getMemberRoles(session.user.id, orgId) : null;
  if (!roles || !isOrgAdmin(roles)) return null;

  return (
    <section
      aria-labelledby="activity-heading"
      className="rounded-xl border bg-card"
    >
      <h2 id="activity-heading" className="border-b p-4 font-semibold">
        Activity
      </h2>
      <div className="flex items-center justify-between gap-4 p-4">
        <p className="text-sm text-muted-foreground">
          See who added members, changed roles, created or deleted voices, and
          started billing.
        </p>
        <Link
          href="/settings/activity"
          className="shrink-0 text-sm font-medium text-primary-text underline-offset-4 hover:underline"
        >
          View activity
        </Link>
      </div>
    </section>
  );
}
