import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import { isPublicPath, landingRewrite } from "@/lib/public-routes";

// Optimistic check only (cookie presence). Real authorization happens
// server-side via auth.api.getSession() in pages and route handlers.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = !!getSessionCookie(request);

  const landing = landingRewrite(pathname, hasSession);
  if (landing) {
    return NextResponse.rewrite(new URL(landing, request.url));
  }

  if (!hasSession && !isPublicPath(pathname)) {
    return NextResponse.redirect(new URL("/sign-in", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
