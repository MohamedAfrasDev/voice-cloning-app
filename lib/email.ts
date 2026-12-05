export type Email = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

/**
 * Email is optional. Without a key and a sender address the app behaves as it
 * did before email existed: no verification, no password reset. That keeps a
 * missing setting from locking everyone out of sign-in.
 */
export function isEmailConfigured() {
  return !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM;
}

/** Sends through Resend. Throws on any failure so callers decide what to do. */
export async function sendEmail({ to, subject, text, html }: Email) {
  // The base URL is overridable only so tests can point at a local stand-in.
  const base = process.env.RESEND_API_URL ?? "https://api.resend.com";

  const response = await fetch(`${base}/emails`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [to],
      subject,
      text,
      html,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    // Status only: the body can echo the recipient's address.
    throw new Error(`Email provider rejected the message (${response.status})`);
  }
}
