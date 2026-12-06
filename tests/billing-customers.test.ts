import assert from "node:assert/strict";
import { test } from "node:test";
import { isBilledToOtherWorkspace } from "../lib/billing-customers";

test("no customer for the email means nothing blocks checkout", () => {
  assert.equal(isBilledToOtherWorkspace([], "org-1"), false);
});

test("a customer already linked to this workspace does not block", () => {
  assert.equal(
    isBilledToOtherWorkspace([{ external_id: "org-1" }], "org-1"),
    false,
  );
});

test("a customer linked to another workspace blocks checkout", () => {
  assert.equal(
    isBilledToOtherWorkspace([{ external_id: "org-2" }], "org-1"),
    true,
  );
});

test("a customer without an external id is ignored", () => {
  assert.equal(
    isBilledToOtherWorkspace([{ external_id: null }], "org-1"),
    false,
  );
});
