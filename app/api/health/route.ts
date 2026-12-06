import { prisma } from "@/lib/db/prisma";
import { checkHealth } from "@/lib/health";

// Public, for uptime monitors. It reports only whether the database answers.
export async function GET() {
  const health = await checkHealth(
    () => prisma.$queryRaw`select 1`,
    process.env.VERCEL_GIT_COMMIT_SHA,
  );

  return Response.json(health, {
    status: health.ok ? 200 : 503,
    headers: { "cache-control": "no-store" },
  });
}
