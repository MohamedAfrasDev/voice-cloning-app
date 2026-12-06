import assert from "node:assert/strict";
import { test } from "node:test";
import { auditToCsv } from "@/lib/audit-csv";
import { auditDetail, auditLabel } from "@/lib/audit-labels";

const row = {
  createdAt: new Date("2026-12-06T10:00:00.000Z"),
  actorName: "Ada",
  action: "voice.deleted",
  targetType: "voice",
  targetId: "v1",
  metadata: null,
  ip: "203.0.113.9",
};

test("a row becomes one line under a header", () => {
  const lines = auditToCsv([row]).trimEnd().split("\r\n");
  assert.equal(lines.length, 2);
  assert.equal(lines[0], "Time,Who,Action,Target type,Target,Details,Address");
  assert.equal(
    lines[1],
    "2026-12-06T10:00:00.000Z,Ada,voice.deleted,voice,v1,,203.0.113.9",
  );
});

test("commas, quotes and line breaks are quoted", () => {
  const csv = auditToCsv([{ ...row, actorName: 'Ada "A", Lovelace\nJr' }]);
  assert.ok(csv.includes('"Ada ""A"", Lovelace\nJr"'));
});

test("a name that would run as a spreadsheet formula is neutralised", () => {
  for (const name of ['=HYPERLINK("http://x")', "+1", "-1", "@SUM(A1)"]) {
    const csv = auditToCsv([{ ...row, actorName: name }]);
    const cell = csv.split("\r\n")[1].split(",")[1];
    assert.ok(cell.replace(/^"/, "").startsWith("'"), name);
  }
});

test("missing values are empty cells", () => {
  const csv = auditToCsv([
    { ...row, actorName: null, targetType: null, targetId: null, ip: null },
  ]);
  assert.equal(
    csv.split("\r\n")[1],
    "2026-12-06T10:00:00.000Z,,voice.deleted,,,,",
  );
});

test("labels fall back to the raw action, and details read plainly", () => {
  assert.equal(auditLabel("voice.deleted"), "Voice deleted");
  assert.equal(auditLabel("something.new"), "something.new");
  assert.equal(auditDetail({ from: "member", to: "admin" }), "member to admin");
  assert.equal(auditDetail({ role: "owner" }), "as owner");
  assert.equal(auditDetail(null), null);
});
