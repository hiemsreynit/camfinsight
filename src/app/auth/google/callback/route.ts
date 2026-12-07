import { connection, type NextRequest, NextResponse } from "next/server";
import { googleLink, googleSignIn } from "@/lib/api/auth";
import { ApiError, gatewayUrl } from "@/lib/api/gateway";
import { ACCESS_COOKIE, HOME_PATH, sessionCookies, SIGN_IN_PATH } from "@/lib/session/cookies";
import { GOOGLE_COOKIE, readGooglePending, SECURITY_PATH } from "@/lib/session/google";

const FAILED = "GOOGLE_SIGN_IN_FAILED";

export async function GET(request: NextRequest) {
  // Always at request time: GATEWAY_URL is set when the container runs, not when the image is built, so without this
  // the build prerenders the 404 below and every Google sign-in lands on it
  await connection();
  if (!gatewayUrl()) return new NextResponse(null, { status: 404 });

  const pending = readGooglePending(request.cookies.get(GOOGLE_COOKIE)?.value);
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const back = pending?.intent === "link" ? SECURITY_PATH : SIGN_IN_PATH;

  const go = (location: string) => {
    const response = new NextResponse(null, { status: 302, headers: { Location: location } });
    response.cookies.delete(GOOGLE_COOKIE);
    return response;
  };
  const fail = (reason: string) => go(`${back}?google_error=${encodeURIComponent(reason)}`);

  if (!pending || !code || params.get("state") !== pending.state) return fail(FAILED);

  const body = { code, redirect_uri: pending.redirect_uri, code_verifier: pending.verifier };
  try {
    if (pending.intent === "link") {
      await googleLink(body, request.cookies.get(ACCESS_COOKIE)?.value);
      return go(`${SECURITY_PATH}?google=linked`);
    }
    const tokens = await googleSignIn(body);
    const response = go(HOME_PATH);
    for (const cookie of sessionCookies(tokens)) response.cookies.set(cookie);
    return response;
  } catch (error) {
    return fail(error instanceof ApiError && error.status > 0 && error.status < 500 ? error.code : FAILED);
  }
}
