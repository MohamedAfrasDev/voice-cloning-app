// Stands in for Polar during e2e runs. It keeps customers and subscriptions in
// memory, so a test can walk through checkout and then use the paid features.
// The app reaches it through POLAR_BASE_URL; nothing leaves the machine.
import http from "node:http";

const PORT = 3102;
const BASE = `http://localhost:${PORT}`;

// external id -> { id, email, subscribed }
const customers = new Map();
// checkout id -> { externalId, successUrl }
const checkouts = new Map();
const events = [];
let counter = 0;
const nextId = (prefix) => `${prefix}_${++counter}`;

const json = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};

const notFound = (res) =>
  json(res, 404, { error: "ResourceNotFound", detail: "Not found" });

function customerState(customer) {
  return {
    id: customer.id,
    external_id: customer.externalId,
    email: customer.email,
    active_subscriptions: customer.subscribed
      ? [{ id: nextId("sub"), status: "active", meters: [] }]
      : [],
    granted_benefits: [],
    active_meters: [],
  };
}

async function readBody(req) {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  return raw ? JSON.parse(raw) : {};
}

function customerFor(externalId) {
  let customer = customers.get(externalId);
  if (!customer) {
    customer = {
      id: nextId("cus"),
      externalId,
      email: `${externalId}@example.test`,
      subscribed: false,
    };
    customers.set(externalId, customer);
  }
  return customer;
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", BASE);
    const path = url.pathname.replace(/\/+$/, "");
    const method = req.method;

    // What Polar's own checkout page would do: take payment, go back to the app.
    const page = path.match(/^\/checkout\/([^/]+)$/);
    if (method === "GET" && page) {
      const checkout = checkouts.get(page[1]);
      if (!checkout) return notFound(res);
      res.writeHead(200, { "content-type": "text/html" });
      res.end(
        `<!doctype html><title>Fake Polar checkout</title>
         <h1>Fake Polar checkout</h1>
         <form method="post" action="/checkout/${page[1]}/pay">
           <button type="submit">Pay now</button>
         </form>`,
      );
      return;
    }

    const pay = path.match(/^\/checkout\/([^/]+)\/pay$/);
    if (method === "POST" && pay) {
      const checkout = checkouts.get(pay[1]);
      if (!checkout) return notFound(res);
      customerFor(checkout.externalId).subscribed = true;
      res.writeHead(303, { location: checkout.successUrl });
      res.end();
      return;
    }

    // Test controls.
    if (method === "GET" && path === "/__test/events") {
      return json(res, 200, events);
    }
    // A customer that already exists, e.g. one billed under another workspace.
    if (method === "POST" && path === "/__test/customers") {
      const body = await readBody(req);
      const customer = customerFor(body.external_id);
      customer.email = body.email;
      return json(res, 200, {});
    }
    if (method === "POST" && path === "/__test/reset") {
      customers.clear();
      checkouts.clear();
      events.length = 0;
      return json(res, 200, {});
    }

    // The parts of the Polar API the app uses.
    const state = path.match(/^\/v1\/customers\/external\/([^/]+)\/state$/);
    if (method === "GET" && state) {
      const customer = customers.get(decodeURIComponent(state[1]));
      return customer ? json(res, 200, customerState(customer)) : notFound(res);
    }

    if (method === "GET" && path === "/v1/customers") {
      const email = url.searchParams.get("email");
      const items = [...customers.values()]
        .filter((c) => !email || c.email === email)
        .map((c) => ({ id: c.id, external_id: c.externalId, email: c.email }));
      return json(res, 200, {
        items,
        pagination: { total_count: items.length, max_page: 1 },
      });
    }

    const external = path.match(/^\/v1\/customers\/external\/([^/]+)$/);
    if (method === "DELETE" && external) {
      customers.delete(decodeURIComponent(external[1]));
      res.writeHead(204).end();
      return;
    }

    if (method === "POST" && path === "/v1/checkouts") {
      const body = await readBody(req);
      const id = nextId("chk");
      customerFor(body.external_customer_id);
      checkouts.set(id, {
        externalId: body.external_customer_id,
        successUrl: body.success_url,
      });
      return json(res, 201, { id, url: `${BASE}/checkout/${id}` });
    }

    if (method === "POST" && path === "/v1/customer-sessions") {
      return json(res, 201, {
        id: nextId("cs"),
        customer_portal_url: `${BASE}/portal`,
      });
    }

    if (method === "POST" && path === "/v1/events/ingest") {
      const body = await readBody(req);
      events.push(...(body.events ?? []));
      return json(res, 200, { inserted: (body.events ?? []).length });
    }

    notFound(res);
  })
  .listen(PORT, () => console.log(`fake polar server on ${PORT}`));
