import { cookies } from "next/headers";
import { connection, type NextRequest, NextResponse } from "next/server";
import { gatewayFetch, gatewayUrl } from "@/lib/api/gateway";
import { ACCESS_COOKIE } from "@/lib/session/cookies";

const SHOPIFY_PAGE = "/settings/integrations/shopify";

export async function GET(request: NextRequest) {
  // Always at request time: GATEWAY_URL is set when the container runs, not when the image is built (see the Google callback)
  await connection();
  const base = gatewayUrl();
  if (!base) return new NextResponse(null, { status: 404 });
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  let location: string | null = null;
  try {
    const answer = await gatewayFetch(`${base}/api/v1/integrations/shopify/callback${request.nextUrl.search}`, {
      redirect: "manual",
      cache: "no-store",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    location = answer.headers.get("location");
  } catch {
    location = null;
  }
  const answered = location ? new URL(location, request.url) : null;
  const target = answered ? `${answered.pathname}${answered.search}` : `${SHOPIFY_PAGE}?error=CONNECT_NOT_CONFIRMED`;
  // Relative: behind a tunnel or a proxy, request.url holds the server's own address, not the one the browser used
  return new NextResponse(null, { status: 302, headers: { Location: target } });
}
