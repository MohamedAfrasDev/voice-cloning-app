import { expect, test } from "@playwright/test";

test("the health check is public and reports a working database", async ({
  request,
}) => {
  const response = await request.get("/api/health");

  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toBe("no-store");
  const body = await response.json();
  expect(body).toMatchObject({ ok: true, database: "up" });
  // Nothing beyond status: no counts, names or connection details.
  expect(Object.keys(body).sort()).toEqual(["database", "ok", "version"]);
});
