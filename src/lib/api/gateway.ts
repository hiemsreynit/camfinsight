import "server-only";

import { connection } from "next/server";
import { DEMO_GATEWAY, demoFetch, isDemoMode } from "@/demo";
import { readableDetail } from "./error-detail";
import { storageProxyPath } from "./storage-url";

export const gatewayUrl = (): string =>
  isDemoMode()
    ? DEMO_GATEWAY
    : (process.env.GATEWAY_URL || process.env.API_URL || process.env.BACKEND_URL || "")
        .trim()
        .replace(/\/api\/v\d+\/?$/, "")
        .replace(/\/+$/, "");

/**
 * `fetch` to the gateway; in demo mode (DEMO_MODE=1) the in-process sample backend answers instead. A `no-store` fetch
 * tells Next the page is dynamic; the demo answer is no fetch, so `connection()` says it instead (no prerender of
 * per-visitor data).
 */
export async function gatewayFetch(url: string, init?: RequestInit): Promise<Response> {
  if (!isDemoMode()) return fetch(url, init);
  await connection();
  return demoFetch(url, init);
}

const storageInternalOrigin = (): string =>
  (process.env.STORAGE_INTERNAL_URL || "").trim().replace(/\/+$/, "");

/**
 * Where this server reaches the storage's S3 API (e.g. its public endpoint), and the host the file links are
 * signed for (that of STORAGE_INTERNAL_URL). Null when either is unset: files are then read through the gateway.
 */
export function storageEndpoint(): { origin: string; signedHost: string } | null {
  if (isDemoMode()) return null;
  const origin = (process.env.STORAGE_PUBLIC_URL || "").trim().replace(/\/+$/, "");
  const internal = storageInternalOrigin();
  if (!origin || !internal) return null;
  try {
    return { origin, signedHost: new URL(internal).host };
  } catch {
    return null;
  }
}

export const normalizeStorageUrl = (url: string | null | undefined): string | null =>
  storageProxyPath(url, gatewayUrl(), storageInternalOrigin());

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly data?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type Envelope<T> = {
  success?: boolean;
  code?: string;
  message?: string;
  /** A string, or (FastAPI validation errors) a list of `{ loc, msg, type }` */
  detail?: unknown;
  error?: { code?: string; message?: string } | string;
  data?: T;
};

export const NETWORK_ERROR = "NETWORK_ERROR";
export const INTERNAL_ERROR = "INTERNAL_ERROR";


function errorFrom(status: number, envelope: Envelope<unknown>): ApiError {
  const errorObj = typeof envelope.error === "object" && envelope.error !== null ? envelope.error : undefined;
  const code =
    envelope.code ??
    errorObj?.code ??
    (status === 429 ? "RATE_LIMIT_EXCEEDED" : status === 404 ? "NOT_FOUND" : INTERNAL_ERROR);
  const message =
    envelope.message ??
    errorObj?.message ??
    readableDetail(envelope.detail) ??
    (typeof envelope.error === "string" ? envelope.error : "");
  return new ApiError(status, code, message, envelope.data);
}

/**
 * How long a backend call may take before it is given up: one slow service must not hold the page (server actions
 * run one after another, so everything queued behind it would wait too). AI jobs and report generation are slower.
 */
const DEFAULT_TIMEOUT_MS = 30_000;
const SLOW_TIMEOUT_MS = 180_000;
const timeoutFor = (path: string) => (path.startsWith("/ai/") || path.startsWith("/reports/") ? SLOW_TIMEOUT_MS : DEFAULT_TIMEOUT_MS);
const TIMED_OUT = "The service took too long to answer. Try again.";
const isTimeout = (error: unknown) => error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError");

/** The answer's `data` with the envelope's own `message` (the server's text for a result, e.g. "Receipt saved") */
export type GatewayAnswer<T> = { data: T; message: string | null };

export async function callGatewayWithMessage<T>(
  path: string,
  { method = "GET", body, token }: { method?: string; body?: unknown; token?: string } = {},
): Promise<GatewayAnswer<T>> {
  const base = gatewayUrl();
  if (!base) throw new ApiError(0, NETWORK_ERROR, "GATEWAY_URL is not set in environment");
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  let response: Response;
  try {
    response = await gatewayFetch(`${base}/api/v1${path}`, {
      method,
      cache: "no-store",
      headers: {
        ...(body === undefined || isFormData ? {} : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutFor(path)),
    });
  } catch (error) {
    if (isTimeout(error)) throw new ApiError(504, "DEPENDENCY_UNAVAILABLE", TIMED_OUT);
    throw new ApiError(0, NETWORK_ERROR, "The service could not be reached");
  }
  const envelope = (await response.json().catch(() => ({}))) as Envelope<T>;
  if (!response.ok) throw errorFrom(response.status, envelope);
  if (envelope && typeof envelope === "object" && "data" in envelope && ("success" in envelope || "code" in envelope)) {
    return { data: envelope.data as T, message: typeof envelope.message === "string" && envelope.message !== "" ? envelope.message : null };
  }
  return { data: envelope as T, message: null };
}

export async function callGateway<T>(
  path: string,
  options: { method?: string; body?: unknown; token?: string } = {},
): Promise<T> {
  return (await callGatewayWithMessage<T>(path, options)).data;
}

export async function callGatewayBinary(
  path: string,
  { method = "GET", body, token }: { method?: string; body?: unknown; token?: string } = {},
): Promise<Uint8Array> {
  const base = gatewayUrl();
  if (!base) throw new ApiError(0, NETWORK_ERROR, "GATEWAY_URL is not set in environment");
  let response: Response;
  try {
    response = await gatewayFetch(`${base}/api/v1${path}`, {
      method,
      cache: "no-store",
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutFor(path)),
    });
  } catch (error) {
    if (isTimeout(error)) throw new ApiError(504, "DEPENDENCY_UNAVAILABLE", TIMED_OUT);
    throw new ApiError(0, NETWORK_ERROR, "The service could not be reached");
  }
  if (!response.ok) throw errorFrom(response.status, (await response.json().catch(() => ({}))) as Envelope<unknown>);
  const buffer = await response.arrayBuffer();
  return new Uint8Array(buffer);
}

