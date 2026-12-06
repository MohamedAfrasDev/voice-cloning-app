// Pages and endpoints reachable without a session.
const PUBLIC_PATHS = [
  "/welcome",
  "/sign-in",
  "/sign-up",
  "/forgot-password",
  "/reset-password",
  "/terms",
  "/privacy",
  "/api/auth",
  // For uptime monitors; reports only whether the database answers.
  "/api/health",
  // Scheduled jobs carry no session; each route checks its own shared secret.
  "/api/cron",
  "/monitoring",
];

/** Matches a whole path segment, so "/terms-admin" doesn't pass for "/terms". */
export function isPublicPath(pathname: string) {
  return PUBLIC_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}

/**
 * Signed-out visitors to the home page see the landing page, at the same
 * address. Signed-in users keep the dashboard.
 */
export function landingRewrite(pathname: string, hasSession: boolean) {
  return !hasSession && pathname === "/" ? "/welcome" : null;
}
