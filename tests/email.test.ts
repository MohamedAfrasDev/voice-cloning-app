import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { isEmailConfigured, sendEmail } from "@/lib/email";
import { passwordResetEmail, verificationEmail } from "@/lib/email-templates";

const original = { ...process.env };
const realFetch = globalThis.fetch;

afterEach(() => {
  process.env = { ...original };
  globalThis.fetch = realFetch;
});

test("email counts as configured only with both a key and a sender", () => {
  delete process.env.RESEND_API_KEY;
  delete process.env.EMAIL_FROM;
  assert.equal(isEmailConfigured(), false);

  process.env.RESEND_API_KEY = "key";
  assert.equal(isEmailConfigured(), false);

  process.env.EMAIL_FROM = "Live Voice <noreply@example.test>";
  assert.equal(isEmailConfigured(), true);

  delete process.env.RESEND_API_KEY;
  assert.equal(isEmailConfigured(), false);
});

test("templates carry the link in both the text and the HTML", () => {
  const url = "https://app.example.test/api/auth/verify-email?token=abc";
  for (const email of [
    verificationEmail("a@example.test", url),
    passwordResetEmail("a@example.test", url),
  ]) {
    assert.equal(email.to, "a@example.test");
    assert.ok(email.text.includes(url));
    assert.ok(email.html.includes(url));
  }
});

test("templates escape markup in the link so it cannot break out", () => {
  const url = 'https://x.test/?a=1&b="><script>alert(1)</script>';
  const { html } = verificationEmail("a@example.test", url);

  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(html.includes("&amp;b=&quot;"));
});

test("sendEmail posts to the provider with the key and sender", async () => {
  process.env.RESEND_API_KEY = "secret-key";
  process.env.EMAIL_FROM = "Live Voice <noreply@example.test>";
  process.env.RESEND_API_URL = "http://mail.test";

  let seen: { url: string; init: RequestInit } | undefined;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    seen = { url, init };
    return new Response("{}", { status: 200 });
  }) as typeof fetch;

  await sendEmail({ to: "a@example.test", subject: "S", text: "T", html: "H" });

  assert.equal(seen?.url, "http://mail.test/emails");
  const headers = seen?.init.headers as Record<string, string>;
  assert.equal(headers.authorization, "Bearer secret-key");
  const body = JSON.parse(String(seen?.init.body));
  assert.deepEqual(body.to, ["a@example.test"]);
  assert.equal(body.from, "Live Voice <noreply@example.test>");
});

test("a provider failure throws without echoing the response body", async () => {
  process.env.RESEND_API_KEY = "key";
  process.env.EMAIL_FROM = "noreply@example.test";
  globalThis.fetch = (async () =>
    new Response("rejected someone@example.test", {
      status: 422,
    })) as typeof fetch;

  await assert.rejects(
    sendEmail({ to: "someone@example.test", subject: "S", text: "T", html: "H" }),
    (err: Error) => {
      assert.ok(err.message.includes("422"));
      assert.ok(!err.message.includes("someone@example.test"));
      return true;
    },
  );
});
