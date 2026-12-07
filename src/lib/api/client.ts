import "server-only";

import { cookies } from "next/headers";
import { ACCESS_COOKIE } from "@/lib/session/cookies";
import { callGateway, callGatewayBinary, callGatewayWithMessage, type GatewayAnswer } from "./gateway";

export { ApiError } from "./gateway";

/** A call as the signed-in user: the access cookie, which the proxy has just refreshed if it had to, as the bearer token. */
export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const store = await cookies();
  return callGateway<T>(path, { ...options, token: store.get(ACCESS_COOKIE)?.value });
}

/** Like `api`, with the server's own message of the result: for the toasts that show it word for word */
export async function apiWithMessage<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<GatewayAnswer<T>> {
  const store = await cookies();
  return callGatewayWithMessage<T>(path, { ...options, token: store.get(ACCESS_COOKIE)?.value });
}

export async function apiBinary(path: string, options: { method?: string; body?: unknown } = {}): Promise<Uint8Array> {
  const store = await cookies();
  return callGatewayBinary(path, { ...options, token: store.get(ACCESS_COOKIE)?.value });
}

