import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import {
  MAX_UPLOAD_SIZE_BYTES,
  createVoiceSchema,
  pendingUploadKey,
  uploadRequestSchema,
} from "@/lib/voice-upload";

const valid = () => ({
  uploadId: randomUUID(),
  name: "Narrator",
  category: "GENERAL",
  language: "en-US",
  consent: true,
});

test("accepts a well-formed voice and trims the name", () => {
  const result = createVoiceSchema.safeParse({ ...valid(), name: "  Alice  " });

  assert.ok(result.success);
  assert.equal(result.data.name, "Alice");
});

test("the upload id must be a UUID, so a client can't pick a storage key", () => {
  for (const uploadId of ["../voices/orgs/other/abc", "abc", "", "a/b"]) {
    assert.ok(!createVoiceSchema.safeParse({ ...valid(), uploadId }).success);
  }
});

test("rejects empty and oversized names and descriptions", () => {
  assert.ok(!createVoiceSchema.safeParse({ ...valid(), name: "   " }).success);
  assert.ok(
    !createVoiceSchema.safeParse({ ...valid(), name: "x".repeat(81) }).success,
  );
  assert.ok(
    !createVoiceSchema.safeParse({
      ...valid(),
      description: "x".repeat(501),
    }).success,
  );
});

test("rejects unknown categories and malformed language tags", () => {
  assert.ok(!createVoiceSchema.safeParse({ ...valid(), category: "X" }).success);

  for (const language of ["", "e", "en/../x", "en US", "x".repeat(40)]) {
    assert.ok(!createVoiceSchema.safeParse({ ...valid(), language }).success);
  }

  for (const language of ["en", "en-US", "zh-Hans-CN", "pt_BR"]) {
    assert.ok(createVoiceSchema.safeParse({ ...valid(), language }).success);
  }
});

test("a voice can't be created without confirmed consent", () => {
  assert.ok(!createVoiceSchema.safeParse({ ...valid(), consent: false }).success);

  for (const consent of [undefined, "true", 1, null]) {
    assert.ok(!createVoiceSchema.safeParse({ ...valid(), consent }).success);
  }
});

test("the declared upload size must be a positive integer within the limit", () => {
  assert.ok(uploadRequestSchema.safeParse({ size: MAX_UPLOAD_SIZE_BYTES }).success);

  for (const size of [0, -1, 1.5, MAX_UPLOAD_SIZE_BYTES + 1, "10", null]) {
    assert.ok(!uploadRequestSchema.safeParse({ size }).success);
  }
});

test("pending uploads live under the organization's own prefix", () => {
  assert.equal(pendingUploadKey("org1", "up1"), "uploads/orgs/org1/up1");
});
