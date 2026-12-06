import * as core from "./billing-core";
import { polar } from "./polar";

// The subscription check, using the real Polar client. The logic is in
// billing-core.ts, which tests exercise with a fake client.

export const hasActiveSubscription = (orgId: string) =>
  core.hasActiveSubscription(polar, orgId);
