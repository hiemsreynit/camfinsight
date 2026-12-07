import { NextResponse, type NextRequest } from "next/server";

// Invitation emails from the identity-service build on `main` (deployed until the next release) link to the API endpoint
// `/api/v1/auth/invitations/{token}/accept` instead of this app's activation page. A browser can't use that endpoint
// (it is a POST), so an invited manager clicking the button landed on a 404. This sends them to the real page, which
// makes that POST itself. identity-service on `dev-cleaned` already links to /accept-invitation/{token} directly.
export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  // Tokens are URL-safe base64; anything else is not an invitation link
  if (!/^[A-Za-z0-9_-]{16,200}$/.test(token)) {
    return NextResponse.redirect(new URL("/sign-in", request.url));
  }
  return NextResponse.redirect(new URL(`/accept-invitation/${token}`, request.url));
}
