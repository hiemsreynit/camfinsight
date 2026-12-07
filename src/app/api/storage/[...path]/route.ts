import http from "node:http";
import https from "node:https";
import { Readable } from "node:stream";
import { cookies } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";
import { gatewayFetch, gatewayUrl, storageEndpoint } from "@/lib/api/gateway";
import { ACCESS_COOKIE } from "@/lib/session/cookies";

const PASSED_HEADERS = ["content-type", "content-length", "cache-control", "content-disposition"] as const;
const STORAGE_TIMEOUT_MS = 30_000;

/**
 * Reads a signed file link from the storage itself. The link is signed for the storage's internal host
 * (e.g. rustfs:9000), so the request carries that host while going to the address this server can reach.
 */
function readFromStorage(target: URL, signedHost: string): Promise<http.IncomingMessage> {
  const client = target.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const request = client.request(
      target,
      // servername: TLS must name the address dialled, not the signed host
      { method: "GET", headers: { host: signedHost }, servername: target.hostname, timeout: STORAGE_TIMEOUT_MS },
      resolve,
    );
    request.on("timeout", () => request.destroy(new Error("The storage took too long to answer.")));
    request.on("error", reject);
    request.end();
  });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) {
    return new NextResponse(null, { status: 401 });
  }

  const { path } = await context.params;
  const safeSegments = (path ?? []).filter((segment) => segment && segment !== "." && segment !== "..");
  if (safeSegments.length === 0 || safeSegments[0].toLowerCase() === "api") {
    return new NextResponse(null, { status: 403 });
  }

  const encodedPath = safeSegments.map((segment) => encodeURIComponent(segment)).join("/");

  // A signed link goes straight to the storage when this server can reach it; anything else through the gateway
  const storage = storageEndpoint();
  if (storage && request.nextUrl.searchParams.has("X-Amz-Signature")) {
    try {
      const upstream = await readFromStorage(new URL(`${storage.origin}/${encodedPath}${request.nextUrl.search}`), storage.signedHost);
      const status = upstream.statusCode ?? 502;
      if (status < 400) {
        const headers = new Headers();
        for (const name of PASSED_HEADERS) {
          const value = upstream.headers[name];
          if (typeof value === "string") headers.set(name, value);
        }
        return new NextResponse(Readable.toWeb(upstream) as ReadableStream<Uint8Array>, { status, headers });
      }
      upstream.resume();
      // An expired or refused link: the gateway is not asked again for a file the storage refused
      if (status === 403 || status === 404) return new NextResponse(null, { status });
    } catch {
      // The storage is unreachable from here: try the gateway
    }
  }

  const base = gatewayUrl();
  if (!base) {
    return new NextResponse(null, { status: 404 });
  }
  const targetUrl = `${base}/${encodedPath}${request.nextUrl.search}`;

  try {
    const upstream = await gatewayFetch(targetUrl, {
      method: "GET",
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!upstream.ok) {
      return new NextResponse(null, { status: upstream.status });
    }

    const headers = new Headers();
    for (const name of PASSED_HEADERS) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }

    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers,
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
