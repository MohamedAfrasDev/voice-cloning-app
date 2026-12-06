import { MIN_CRON_SECRET_LENGTH } from "./cron-auth";

type Settings = Record<string, string | undefined>;

/**
 * Settings that are valid but almost certainly wrong in production, such as a
 * local address or the test billing server. Warnings only: the end-to-end
 * suite runs a production build on this machine with exactly such settings.
 */
export function configWarnings(settings: Settings): string[] {
  const warnings: string[] = [];

  for (const name of ["APP_URL", "BETTER_AUTH_URL"]) {
    if (/localhost|127\.0\.0\.1/.test(settings[name] ?? "")) {
      warnings.push(
        `${name} points at this machine; links in emails will break`,
      );
    }
  }

  if (settings.POLAR_SERVER !== "production") {
    warnings.push(
      "POLAR_SERVER is not 'production'; no real payments are taken",
    );
  }

  if ((settings.CRON_SECRET ?? "").length < MIN_CRON_SECRET_LENGTH) {
    warnings.push(
      `CRON_SECRET is missing or shorter than ${MIN_CRON_SECRET_LENGTH} characters; the usage retry job is refused`,
    );
  }

  if (!settings.RESEND_API_KEY || !settings.EMAIL_FROM) {
    warnings.push(
      "Email is not configured; accounts are not verified and passwords can't be reset",
    );
  }

  return warnings;
}
