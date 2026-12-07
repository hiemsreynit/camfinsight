import { type NextRequest, NextResponse } from "next/server";
import { ApiError, callGateway, gatewayUrl } from "@/lib/api/gateway";
import { isDemoMode } from "@/lib/demo-mode";
import {
  ACCESS_COOKIE,
  HOME_PATH,
  isEndedReason,
  REFRESH_COOKIE,
  sessionCookies,
  SIGN_IN_PATH,
  signInAfter,
  type Tokens,
} from "@/lib/session/cookies";

const SIGNED_OUT_ONLY = ["/sign-in", "/sign-up", "/forgot-password", "/verify-email"];
const SIGNED_OUT_PREFIXES = ["/accept-invitation"];
const isSignedOutRoute = (path: string) =>
  path === "/" ||
  SIGNED_OUT_ONLY.includes(path) ||
  SIGNED_OUT_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/banking",
  "/sales",
  "/items",
  "/advisor",
  "/forecasting",
  "/monthly-reports",
  "/branches",
  "/financial-records",
  "/notifications",
  "/settings",
  "/business-setup",
  "/restore-business",
  "/change-password",
];

const isProtectedRoute = (path: string) =>
  PROTECTED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));

function clearSession(response: NextResponse) {
  response.cookies.delete(ACCESS_COOKIE);
  response.cookies.delete(REFRESH_COOKIE);
  return response;
}

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const to = (path: string) => NextResponse.redirect(new URL(path, request.url));

  if (pathname === SIGN_IN_PATH && isEndedReason(searchParams.get("reason"))) {
    return clearSession(NextResponse.next());
  }

  const access = request.cookies.get(ACCESS_COOKIE)?.value;
  const refresh = request.cookies.get(REFRESH_COOKIE)?.value;

  if (!access && !refresh) {
    // Demo mode: no sign-in form in the way; /demo signs in with the demo owner and comes back here
    if (isDemoMode() && (isProtectedRoute(pathname) || pathname === "/sign-up")) {
      const next = isProtectedRoute(pathname) ? `${pathname}${request.nextUrl.search}` : HOME_PATH;
      return to(`/demo?next=${encodeURIComponent(next)}`);
    }
    if (isProtectedRoute(pathname)) return to(SIGN_IN_PATH);
    return NextResponse.next();
  }

  if (isSignedOutRoute(pathname)) {
    return to(HOME_PATH);
  }

  if (access || !refresh || !gatewayUrl()) return NextResponse.next();

  try {
    const tokens = await callGateway<Tokens>("/auth/refresh", {
      method: "POST",
      body: { refresh_token: refresh },
    });
    const cookies = sessionCookies(tokens);
    for (const cookie of cookies) request.cookies.set(cookie.name, cookie.value);
    const headers = new Headers(request.headers);
    headers.set("cookie", request.cookies.toString());
    const response = NextResponse.next({ request: { headers } });
    for (const cookie of cookies) response.cookies.set(cookie);
    return response;
  } catch (error) {
    if (error instanceof ApiError) {
      if (isEndedReason(error.code)) {
        return clearSession(to(signInAfter(error.code)));
      }
      if (error.status === 401 || error.status === 403 || error.code === "UNAUTHENTICATED") {
        return clearSession(to(signInAfter("SESSION_EXPIRED")));
      }
    }
    return NextResponse.next();
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.[\\w]+$).*)"],
};
