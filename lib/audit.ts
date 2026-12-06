import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/db/prisma";

// The audit log is append-only: this file is the only writer and it only
// inserts. Nothing here updates or deletes an event. Rows leave only when their
// workspace is deleted, or through the retention job.

/** Everything the log records. A new action must be added here first. */
export const AUDIT_ACTIONS = {
  memberAdded: "member.added",
  memberRemoved: "member.removed",
  memberRoleChanged: "member.role_changed",
  invitationCreated: "invitation.created",
  voiceCreated: "voice.created",
  voiceDeleted: "voice.deleted",
  generationDeleted: "generation.deleted",
  checkoutStarted: "billing.checkout_started",
  portalOpened: "billing.portal_opened",
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];

export const AUDIT_ACTION_VALUES = Object.values(
  AUDIT_ACTIONS,
) as AuditAction[];

export interface AuditInput {
  orgId: string;
  /** Null when no signed-in person took the action. */
  actorUserId: string | null;
  action: AuditAction;
  targetType?: string;
  targetId?: string;
  /** Short facts such as a role or a name. Never text content or secrets. */
  metadata?: Record<string, string | number | boolean | null>;
  ip?: string | null;
}

/**
 * Records one event. Never throws: a logging problem must not undo or block
 * what the person did, so a failure goes to Sentry instead. Returns whether
 * the event was written.
 */
export async function recordAudit(event: AuditInput) {
  try {
    await prisma.auditEvent.create({
      data: {
        orgId: event.orgId,
        actorUserId: event.actorUserId,
        action: event.action,
        targetType: event.targetType,
        targetId: event.targetId,
        metadata: event.metadata,
        ip: event.ip ?? null,
      },
    });
    return true;
  } catch (err) {
    Sentry.captureException(err, {
      tags: { area: "audit" },
      extra: { action: event.action, orgId: event.orgId },
    });
    return false;
  }
}

/** The caller's address from the proxy header, or null when there isn't one. */
export function clientIp(requestHeaders: Pick<Headers, "get">) {
  const forwarded = requestHeaders.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  return first || null;
}
