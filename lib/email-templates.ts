import type { Email } from "./email";

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function layout(heading: string, intro: string, action: string, url: string, outro: string) {
  const safeUrl = escapeHtml(url);
  const html = `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#0f172a">
  <h1 style="font-size:20px;margin:0 0 12px">${escapeHtml(heading)}</h1>
  <p style="line-height:1.5">${escapeHtml(intro)}</p>
  <p><a href="${safeUrl}" style="display:inline-block;background:#06b6d4;color:#0f172a;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">${escapeHtml(action)}</a></p>
  <p style="line-height:1.5;color:#475569;font-size:14px">If the button doesn't work, paste this link into your browser:<br><a href="${safeUrl}" style="color:#475569;word-break:break-all">${safeUrl}</a></p>
  <p style="line-height:1.5;color:#475569;font-size:14px">${escapeHtml(outro)}</p>
</div>`;
  const text = `${heading}\n\n${intro}\n\n${action}: ${url}\n\n${outro}\n`;
  return { html, text };
}

export function verificationEmail(to: string, url: string): Email {
  return {
    to,
    subject: "Verify your email for Live Voice",
    ...layout(
      "Confirm your email address",
      "Thanks for signing up. Confirm your email to start using your Live Voice workspace. The link works for one hour.",
      "Verify email",
      url,
      "If you didn't create an account, you can ignore this message.",
    ),
  };
}

export function passwordResetEmail(to: string, url: string): Email {
  return {
    to,
    subject: "Reset your Live Voice password",
    ...layout(
      "Reset your password",
      "We received a request to reset your password. The link works for one hour and can be used once.",
      "Choose a new password",
      url,
      "If you didn't ask for this, you can ignore this message. Your password stays the same.",
    ),
  };
}
