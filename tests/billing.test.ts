import assert from "node:assert/strict";
import { test } from "node:test";
import { errors } from "@polar-sh/sdk/2026-10";
import { TRPCError } from "@trpc/server";
import {
  createCheckoutUrl,
  emailBilledToOtherWorkspace,
  getBillingStatus,
  hasActiveSubscription,
  type CheckoutClient,
} from "../lib/billing-core";

// A Polar client that answers from fixed data and records what it was asked.
function fakePolar({
  state,
  customers = [],
  checkout = { url: "https://polar.test/checkout" },
}: {
  // An error to throw, or the customer state to return.
  state?: unknown;
  customers?: { external_id?: string | null }[] | Error;
  checkout?: { url?: string | null } | Error;
}) {
  const calls = { checkouts: 0, lists: 0 };
  const client = {
    customers: {
      getStateExternal: async () => {
        if (state instanceof Error) throw state;
        return state ?? { id: "cus_1", active_subscriptions: [] };
      },
      list: async () => {
        calls.lists++;
        if (customers instanceof Error) throw customers;
        return { items: customers };
      },
    },
    checkouts: {
      create: async () => {
        calls.checkouts++;
        if (checkout instanceof Error) throw checkout;
        return checkout;
      },
    },
  } as unknown as CheckoutClient;
  return { client, calls };
}

const notFound = () => new errors.ResourceNotFound(404, {} as never);
const polarError = (statusCode: number) =>
  Object.assign(new Error(`status ${statusCode}`), { statusCode });

const active = { id: "cus_1", active_subscriptions: [{ meters: [] }] };
const params = {
  orgId: "org-1",
  email: "owner@example.test",
  productId: "prod_1",
  successUrl: "https://app.test",
};

async function codeOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (err) {
    assert.ok(err instanceof TRPCError, "expected a TRPCError");
    return err.code;
  }
  assert.fail("expected the call to throw");
}

// hasActiveSubscription

test("an active subscription is detected", async () => {
  const { client } = fakePolar({ state: active });
  assert.equal(await hasActiveSubscription(client, "org-1"), true);
});

test("a customer without subscriptions has none", async () => {
  const { client } = fakePolar({});
  assert.equal(await hasActiveSubscription(client, "org-1"), false);
});

test("a workspace that never checked out has no subscription", async () => {
  const { client } = fakePolar({ state: notFound() });
  assert.equal(await hasActiveSubscription(client, "org-1"), false);
});

test("an unreachable Polar is an error, not 'no subscription'", async () => {
  const { client } = fakePolar({ state: new Error("network down") });
  await assert.rejects(hasActiveSubscription(client, "org-1"), /network down/);
});

// getBillingStatus

test("status adds up the meters of every active subscription", async () => {
  const { client } = fakePolar({
    state: {
      id: "cus_1",
      active_subscriptions: [
        { meters: [{ amount: 120 }, { amount: 30 }] },
        { meters: [{ amount: 50 }, {}] },
      ],
    },
  });
  assert.deepEqual(await getBillingStatus(client, "org-1"), {
    hasActiveSubscription: true,
    customerId: "cus_1",
    estimatedCostCents: 200,
  });
});

test("status for an unknown workspace is empty, not an error", async () => {
  const { client } = fakePolar({ state: notFound() });
  assert.deepEqual(await getBillingStatus(client, "org-1"), {
    hasActiveSubscription: false,
    customerId: null,
    estimatedCostCents: 0,
  });
});

test("status passes other Polar errors on", async () => {
  const { client } = fakePolar({ state: new Error("boom") });
  await assert.rejects(getBillingStatus(client, "org-1"), /boom/);
});

// emailBilledToOtherWorkspace

test("a failed customer lookup doesn't block checkout", async () => {
  const { client } = fakePolar({ customers: new Error("down") });
  assert.equal(
    await emailBilledToOtherWorkspace(client, "a@example.test", "org-1"),
    false,
  );
});

// createCheckoutUrl

test("checkout returns Polar's URL and sends the workspace id", async () => {
  const { client, calls } = fakePolar({});
  assert.equal(
    await createCheckoutUrl(client, params),
    "https://polar.test/checkout",
  );
  assert.equal(calls.checkouts, 1);
});

test("a workspace that already pays can't start a second checkout", async () => {
  const { client, calls } = fakePolar({ state: active });
  assert.equal(await codeOf(createCheckoutUrl(client, params)), "CONFLICT");
  assert.equal(calls.checkouts, 0);
});

test("an email billed under another workspace stops before Polar's checkout", async () => {
  const { client, calls } = fakePolar({
    customers: [{ external_id: "org-2" }],
  });
  assert.equal(await codeOf(createCheckoutUrl(client, params)), "CONFLICT");
  assert.equal(calls.checkouts, 0);
});

test("the email's own workspace may check out", async () => {
  const { client } = fakePolar({ customers: [{ external_id: "org-1" }] });
  assert.equal(
    await createCheckoutUrl(client, params),
    "https://polar.test/checkout",
  );
});

test("a Polar rejection becomes a readable conflict", async () => {
  const { client } = fakePolar({ checkout: polarError(422) });
  assert.equal(await codeOf(createCheckoutUrl(client, params)), "CONFLICT");
});

test("a Polar outage is not disguised as a conflict", async () => {
  const { client } = fakePolar({ checkout: polarError(503) });
  await assert.rejects(createCheckoutUrl(client, params), /status 503/);
});

test("a checkout without a URL is an internal error", async () => {
  const { client } = fakePolar({ checkout: { url: null } });
  assert.equal(
    await codeOf(createCheckoutUrl(client, params)),
    "INTERNAL_SERVER_ERROR",
  );
});
