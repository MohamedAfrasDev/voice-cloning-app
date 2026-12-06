import { isAuthorizedCron } from "@/lib/cron-auth";
import { deleteAudio } from "@/lib/r2";
import { runRetention } from "@/lib/retention";

export const maxDuration = 300;

// Called daily by .github/workflows/retention.yml. It deletes data, so it
// takes a shared secret instead of a user session.
export async function POST(request: Request) {
  if (
    !isAuthorizedCron(
      request.headers.get("authorization"),
      process.env.CRON_SECRET,
    )
  ) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await runRetention({ deleteAudio });
    return Response.json(result);
  } catch {
    // Already reported to Sentry. A non-2xx makes the workflow fail, which
    // emails the owner.
    return Response.json(
      { error: "Retention did not finish" },
      { status: 500 },
    );
  }
}
