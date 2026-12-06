import { createTRPCRouter } from "../init";
import { voiceRouter } from "./voices";
import { generationsRouter } from "./generations";
import { billingRouter } from "./billing";
import { auditRouter } from "./audit";

/** The routers are passed in so tests can swap the one that calls Polar. */
export function createAppRouter(routers: { billing: typeof billingRouter }) {
  return createTRPCRouter({
    voices: voiceRouter,
    generations: generationsRouter,
    billing: routers.billing,
    audit: auditRouter,
  });
}

export const appRouter = createAppRouter({ billing: billingRouter });

// export type definition of API
export type AppRouter = typeof appRouter;
