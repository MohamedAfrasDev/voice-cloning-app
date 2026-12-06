import { createTRPCRouter } from "../init";
import { voiceRouter } from "./voices";
import { generationsRouter } from "./generations";
import { billingRouter } from "./billing";

/** The routers are passed in so tests can swap the one that calls Polar. */
export function createAppRouter(routers: { billing: typeof billingRouter }) {
  return createTRPCRouter({
    voices: voiceRouter,
    generations: generationsRouter,
    billing: routers.billing,
  });
}

export const appRouter = createAppRouter({ billing: billingRouter });

// export type definition of API
export type AppRouter = typeof appRouter;
