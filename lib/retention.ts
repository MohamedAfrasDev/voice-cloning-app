import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/db/prisma";

/** Generations, and their audio, are removed after this many days. */
export const GENERATION_RETENTION_DAYS = 90;
/** Audit events are removed after this many days (12 months). */
export const AUDIT_RETENTION_DAYS = 365;

// Keeps one run short; the next daily run takes the rest.
const BATCH_SIZE = 200;
const MAX_BATCHES = 10;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface RetentionDeps {
  /** Removes one stored audio file. A missing file is not an error. */
  deleteAudio(key: string): Promise<void>;
  now?: () => Date;
}

export interface RetentionResult {
  generations: number;
  /** Generations kept for the next run because their audio could not be removed. */
  generationsSkipped: number;
  auditEvents: number;
  sessions: number;
  verifications: number;
  rateLimitBuckets: number;
}

/**
 * Removes expired generations. The audio goes first and the row only after it,
 * so a storage failure leaves the row to be found again on the next run
 * instead of orphaning a file nobody can find. Safe to repeat.
 */
export async function purgeGenerations(deps: RetentionDeps) {
  const now = deps.now?.() ?? new Date();
  const cutoff = new Date(now.getTime() - GENERATION_RETENTION_DAYS * DAY_MS);

  let deleted = 0;
  let skipped = 0;
  // Rows whose audio failed stay matched by the query, so they are excluded
  // from later batches in this run instead of being retried at once.
  const skippedIds: string[] = [];

  for (let batch = 0; batch < MAX_BATCHES; batch++) {
    const old = await prisma.generation.findMany({
      where: {
        createdAt: { lt: cutoff },
        status: { in: ["COMPLETED", "FAILED"] },
        id: { notIn: skippedIds },
      },
      select: { id: true, r2ObjectKey: true },
      orderBy: { createdAt: "asc" },
      take: BATCH_SIZE,
    });
    if (old.length === 0) break;

    const removable: string[] = [];
    for (const generation of old) {
      try {
        if (generation.r2ObjectKey) {
          await deps.deleteAudio(generation.r2ObjectKey);
        }
        removable.push(generation.id);
      } catch (err) {
        skipped++;
        skippedIds.push(generation.id);
        Sentry.captureException(err, {
          tags: { area: "retention-audio" },
          extra: { generationId: generation.id },
        });
      }
    }

    if (removable.length > 0) {
      const { count } = await prisma.generation.deleteMany({
        where: { id: { in: removable } },
      });
      deleted += count;
    }

    if (old.length < BATCH_SIZE) break;
  }

  return { deleted, skipped };
}

/** Removes audit events past their retention period. */
export async function purgeAuditEvents(now = new Date()) {
  const cutoff = new Date(now.getTime() - AUDIT_RETENTION_DAYS * DAY_MS);
  const { count } = await prisma.auditEvent.deleteMany({
    where: { createdAt: { lt: cutoff } },
  });
  return count;
}

/** Removes rows that no longer do anything: expired sessions and the like. */
export async function purgeExpired(now = new Date()) {
  const [sessions, verifications, rateLimitBuckets] = await Promise.all([
    prisma.session.deleteMany({ where: { expiresAt: { lt: now } } }),
    prisma.verification.deleteMany({ where: { expiresAt: { lt: now } } }),
    prisma.rateLimitBucket.deleteMany({ where: { expiresAt: { lt: now } } }),
  ]);

  return {
    sessions: sessions.count,
    verifications: verifications.count,
    rateLimitBuckets: rateLimitBuckets.count,
  };
}

/** One retention run. Each part is independent, so one failing doesn't stop the rest. */
export async function runRetention(
  deps: RetentionDeps,
): Promise<RetentionResult> {
  const now = deps.now?.() ?? new Date();
  const result: RetentionResult = {
    generations: 0,
    generationsSkipped: 0,
    auditEvents: 0,
    sessions: 0,
    verifications: 0,
    rateLimitBuckets: 0,
  };

  const step = async (area: string, work: () => Promise<void>) => {
    try {
      await work();
    } catch (err) {
      Sentry.captureException(err, { tags: { area } });
      throw err;
    }
  };

  const errors: unknown[] = [];
  const attempt = async (area: string, work: () => Promise<void>) => {
    try {
      await step(area, work);
    } catch (err) {
      errors.push(err);
    }
  };

  await attempt("retention-generations", async () => {
    const { deleted, skipped } = await purgeGenerations(deps);
    result.generations = deleted;
    result.generationsSkipped = skipped;
  });
  await attempt("retention-audit", async () => {
    result.auditEvents = await purgeAuditEvents(now);
  });
  await attempt("retention-expired", async () => {
    Object.assign(result, await purgeExpired(now));
  });

  if (errors.length > 0) {
    throw new AggregateError(errors, "Retention did not finish");
  }
  return result;
}
