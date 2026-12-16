import { type NextRequest, NextResponse } from "next/server";
import {
  googleLoginConfigured,
  localDevelopmentAccess,
  ownerEmail,
  localLogoutCookie,
} from "@/lib/auth/config";
import { auth } from "@/auth";

const requirePageSession = auth((request) => {
  if (request.auth?.user?.email?.toLowerCase() === ownerEmail())
    return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
});

export function proxy(
  request: NextRequest,
  event: Parameters<typeof requirePageSession>[1],
) {
  // API routes enforce session or cron authorization at the handler boundary.
  if (
    request.nextUrl.pathname.startsWith("/api/") ||
    request.nextUrl.pathname === "/login" ||
    (localDevelopmentAccess() && !request.cookies.has(localLogoutCookie))
  )
    return NextResponse.next();
  if (!googleLoginConfigured())
    return NextResponse.redirect(new URL("/login", request.url));
  return requirePageSession(request, event);
}
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
