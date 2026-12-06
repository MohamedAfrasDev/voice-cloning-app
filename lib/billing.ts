import * as core from "./billing-core";
import { polar } from "./polar";

// The app's billing functions, using the real Polar client. The logic is in
// billing-core.ts, which tests exercise with a fake client.

export const hasActiveSubscription = (orgId: string) =>
  core.hasActiveSubscription(polar, orgId);

export const getBillingStatus = (orgId: string) =>
  core.getBillingStatus(polar, orgId);

export const createCheckoutUrl = (
  params: Parameters<typeof core.createCheckoutUrl>[1],
) => core.createCheckoutUrl(polar, params);
