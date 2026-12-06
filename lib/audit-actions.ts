// The actions the log records. In its own file, with no imports, because the
// activity page runs in the browser and must not pull in the database client.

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
