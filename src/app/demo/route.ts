import { connection, type NextRequest, NextResponse } from "next/server";
import { signIn, signOut } from "@/lib/api/auth";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, isDemoMode } from "@/lib/demo-mode";
import { HOME_PATH, REFRESH_COOKIE, SIGN_IN_PATH, sessionCookies } from "@/lib/session/cookies";

/**
 * Demo mode only: opens the app with no sign-in form. `/demo` signs in as the Business Owner, `/demo?role=manager`
 * as the Branch Manager (switching from the current demo session), then goes to `next` (a path in this app) or the
 * dashboard. Outside demo mode there is no such page.
 */
export async function GET(request: NextRequest) {
  await connection();
  if (!isDemoMode()) return new NextResponse(null, { status: 404 });

  const params = request.nextUrl.searchParams;
  const role = params.get("role") === "manager" ? "manager" : "owner";
  const next = params.get("next");
  // Only a path of this app: never `//host` or a full URL
  const target = next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/demo") ? next : HOME_PATH;

  // Ends the current demo session first, so its sample-data copy is freed
  const previous = request.cookies.get(REFRESH_COOKIE)?.value;
  if (previous) await signOut(previous).catch(() => null);

  try {
    const tokens = await signIn(DEMO_ACCOUNTS[role].email, DEMO_PASSWORD);
    // Relative: behind a proxy, request.url holds the server's own address, not the one the browser used
    const response = new NextResponse(null, { status: 302, headers: { Location: target } });
    for (const cookie of sessionCookies(tokens)) response.cookies.set(cookie);
    return response;
  } catch {
    return new NextResponse(null, { status: 302, headers: { Location: SIGN_IN_PATH } });
  }
}
