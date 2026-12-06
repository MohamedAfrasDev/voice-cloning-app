import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/db/prisma";

export interface GenerationUsage {
  generationId: string;
  orgId: string;
  characters: number;
  occurredAt: Date;
}

const RETRY_BATCH_SIZE = 100;

/** Sends one usage event to the billing provider. Tests pass a fake. */
export type IngestUsage = (usage: GenerationUsage) => Promise<unknown>;

// Loaded on first use, so importing this module doesn't need Polar's settings.
const ingestWithPolar: IngestUsage = async (usage) => {
  const { polar } = await import("@/lib/polar");
  return polar.events.ingest({
    events: [
      {
        name: "tts_generation",
        // Polar skips an external_id it has already seen, so resending an
        // event whose first response was lost doesn't bill it twice.
        external_id: `tts_generation:${usage.generationId}`,
        external_customer_id: usage.orgId,
        metadata: { characters: usage.characters },
        timestamp: usage.occurredAt.toISOString(),
      },
    ],
  });
};

// Never throws: billing problems must not fail a stored generation.
export async function recordUsage(
  usage: GenerationUsage,
  ingestUsage: IngestUsage = ingestWithPolar,
) {
  try {
    await ingestUsage(usage);
  } catch (ingestError) {
    // Also in the host's logs, with the status when Polar sent one.
    const status = (ingestError as { statusCode?: number } | null)?.statusCode;
    console.error(
      `[usage] Polar ingestion failed${status ? ` (${status})` : ""}: ${ingestError instanceof Error ? ingestError.message : ingestError}`,
    );
    Sentry.captureException(ingestError, {
      tags: { area: "usage-ingestion" },
      extra: { generationId: usage.generationId },
    });

    try {
      await prisma.pendingUsageEvent.upsert({
        where: { generationId: usage.generationId },
        create: usage,
        update: {},
      });
    } catch (persistError) {
      Sentry.captureException(persistError, {
        tags: { area: "usage-persistence" },
        extra: { ...usage },
      });
    }
  }
}

export async function retryPendingUsageEvents(
  {
    orgId: onlyOrgId,
    limit,
  }: {
    orgId?: string;
    /** Most events to attempt in this call; unlimited when omitted. */
    limit?: number;
  } = {},
  ingestUsage: IngestUsage = ingestWithPolar,
) {
  let sent = 0;
  let failed = 0;
  let lastError: unknown;
  let cursor = "";

  while (limit === undefined || sent + failed < limit) {
    // Page by id so events that keep failing don't block the ones after them.
    const batch = await prisma.pendingUsageEvent.findMany({
      where: {
        generationId: { gt: cursor },
        ...(onlyOrgId ? { orgId: onlyOrgId } : {}),
      },
      orderBy: { generationId: "asc" },
      take:
        limit === undefined
          ? RETRY_BATCH_SIZE
          : Math.min(RETRY_BATCH_SIZE, limit - sent - failed),
    });

    if (batch.length === 0) break;

    for (const { generationId, orgId, characters, occurredAt } of batch) {
      cursor = generationId;

      try {
        await ingestUsage({ generationId, orgId, characters, occurredAt });
        // deleteMany tolerates a concurrent run having removed the row.
        await prisma.pendingUsageEvent.deleteMany({ where: { generationId } });
        sent++;
      } catch (err) {
        lastError = err;
        failed++;
      }
    }
  }

  return { sent, failed, lastError };
}
