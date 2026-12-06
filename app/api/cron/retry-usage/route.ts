import * as Sentry from "@sentry/nextjs";
import { isAuthorizedCron } from "@/lib/cron-auth";
import { failStuckGenerations } from "@/lib/generation-service";
import { retryPendingUsageEvents } from "@/lib/usage-events";

// Keeps one run short even after a long outage; the next run takes the rest.
const MAX_EVENTS_PER_RUN = 200;

export const maxDuration = 60;

// Called on a schedule by .github/workflows/retry-usage.yml. It changes
// billing state, so it takes a shared secret instead of a user session.
export async function POST(request: Request) {
  if (
    !isAuthorizedCron(
      request.headers.get("authorization"),
      process.env.CRON_SECRET,
    )
  ) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { sent, failed, lastError } = await retryPendingUsageEvents({
    limit: MAX_EVENTS_PER_RUN,
  });

  // Same schedule: end generations that stopped mid-run, giving back their
  // quota. A failure here must not hide the billing result below.
  let expired = 0;
  try {
    expired = await failStuckGenerations();
  } catch (err) {
    Sentry.captureException(err, { tags: { area: "generation-sweep" } });
  }

  if (failed > 0) {
    Sentry.captureException(lastError, {
      tags: { area: "usage-retry" },
      extra: { sent, failed },
    });
    // A non-2xx makes the scheduled workflow fail, which emails the owner.
    return Response.json({ sent, failed, expired }, { status: 502 });
  }

  return Response.json({ sent, failed, expired });
}
