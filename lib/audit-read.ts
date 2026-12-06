import { prisma } from "@/lib/db/prisma";
import type { AuditAction } from "@/lib/audit-actions";

export const AUDIT_PAGE_SIZE = 25;

/** Replaces user ids with names. A removed account shows as null. */
async function withActorNames<T extends { actorUserId: string | null }>(
  events: T[],
) {
  const ids = [
    ...new Set(events.flatMap((e) => (e.actorUserId ? [e.actorUserId] : []))),
  ];
  const users = ids.length
    ? await prisma.user.findMany({
        where: { id: { in: ids } },
        select: { id: true, name: true },
      })
    : [];
  const names = new Map(users.map((u) => [u.id, u.name]));

  return events.map((e) => ({
    ...e,
    actorName: e.actorUserId ? (names.get(e.actorUserId) ?? null) : null,
  }));
}

/** One page of a workspace's events, newest first. Only that workspace's. */
export async function listAuditEvents(
  orgId: string,
  {
    action,
    cursor,
    limit = AUDIT_PAGE_SIZE,
  }: { action?: AuditAction; cursor?: string; limit?: number } = {},
) {
  const rows = await prisma.auditEvent.findMany({
    where: { orgId, ...(action ? { action } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 0 } : {}),
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;

  return {
    items: await withActorNames(page),
    nextCursor: hasMore ? rows[limit].id : null,
  };
}
