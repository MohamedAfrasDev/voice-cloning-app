// Pages and endpoints reachable without a session.
const PUBLIC_PATHS = [
  "/sign-in",
  "/sign-up",
  "/terms",
  "/privacy",
  "/api/auth",
  "/monitoring",
];

/** Matches a whole path segment, so "/terms-admin" doesn't pass for "/terms". */
export function isPublicPath(pathname: string) {
  return PUBLIC_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}
