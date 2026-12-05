import { createHash, timingSafeEqual } from "node:crypto";

/** Short secrets are guessable, so refuse them rather than run with a weak one. */
export const MIN_CRON_SECRET_LENGTH = 32;

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

/**
 * Checks a `Bearer <secret>` header against the configured secret. Fails
 * closed: with no usable secret configured, nothing is authorized.
 */
export function isAuthorizedCron(
  authorization: string | null,
  secret: string | undefined,
) {
  if (!secret || secret.length < MIN_CRON_SECRET_LENGTH) return false;
  if (!authorization?.startsWith("Bearer ")) return false;

  const presented = authorization.slice("Bearer ".length);
  // Hashing first gives equal-length buffers, which timingSafeEqual requires.
  return timingSafeEqual(digest(presented), digest(secret));
}
