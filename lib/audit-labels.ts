import { AUDIT_ACTIONS, type AuditAction } from "./audit-actions";

/** What each action is called in the activity page. */
export const AUDIT_LABELS: Record<AuditAction, string> = {
  [AUDIT_ACTIONS.memberAdded]: "Member added",
  [AUDIT_ACTIONS.memberRemoved]: "Member removed",
  [AUDIT_ACTIONS.memberRoleChanged]: "Role changed",
  [AUDIT_ACTIONS.invitationCreated]: "Invitation sent",
  [AUDIT_ACTIONS.voiceCreated]: "Voice created",
  [AUDIT_ACTIONS.voiceDeleted]: "Voice deleted",
  [AUDIT_ACTIONS.generationDeleted]: "Generation deleted",
  [AUDIT_ACTIONS.checkoutStarted]: "Checkout started",
  [AUDIT_ACTIONS.portalOpened]: "Billing portal opened",
};

export function auditLabel(action: string) {
  return AUDIT_LABELS[action as AuditAction] ?? action;
}

/** A short detail line such as "owner to admin", or null when there is none. */
export function auditDetail(metadata: unknown) {
  if (!metadata || typeof metadata !== "object") return null;
  const m = metadata as Record<string, unknown>;
  if (typeof m.from === "string" && typeof m.to === "string") {
    return `${m.from} to ${m.to}`;
  }
  if (typeof m.role === "string") return `as ${m.role}`;
  return null;
}
