import "server-only";

import { DEMO_GATEWAY, serveFile } from "./core/files";
import { DemoError, WithMessage, envelope, errorResponse, json } from "./core/http";
import { type Ctx, Router, unauthenticated } from "./core/router";
import { bearer } from "./core/session";
import { type DemoDb, sandbox } from "./core/store";
import { registerAll } from "./domains";

/**
 * Demo mode: the app runs with no backend. Every gateway call is answered in-process by these handlers, from sample
 * data kept per visitor (see core/store.ts). Turned on with DEMO_MODE=1; nothing here runs otherwise.
 */

export { isDemoMode } from "@/lib/demo-mode";

export { DEMO_GATEWAY };

let router: Router | null = null;
const routes = () => {
  if (!router) {
    router = new Router();
    registerAll(router);
  }
  return router;
};

async function readBody(init: RequestInit | undefined): Promise<{ body: unknown; form: FormData | null }> {
  const raw = init?.body;
  if (raw === undefined || raw === null) return { body: undefined, form: null };
  if (typeof FormData !== "undefined" && raw instanceof FormData) return { body: undefined, form: raw };
  if (typeof raw === "string") {
    try {
      return { body: JSON.parse(raw), form: null };
    } catch {
      return { body: raw, form: null };
    }
  }
  return { body: undefined, form: null };
}

/** Answers a request the app meant for the gateway. Same shape as `fetch`, so the callers don't change. */
export async function demoFetch(input: string | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input), DEMO_GATEWAY);
  const method = (init?.method ?? "GET").toUpperCase();
  const headers = new Headers(init?.headers);
  const token = bearer(headers);
  const session = token && token.kind === "a" && token.expiresAt > Date.now() ? token : null;
  const db: DemoDb | null = session ? sandbox(session.sid) : null;

  // Stored files (the /api/storage proxy reads them with the visitor's token)
  if (url.pathname.startsWith("/demo-files/")) {
    return serveFile(db, url.pathname) ?? new Response(null, { status: 404 });
  }

  if (!url.pathname.startsWith("/api/v1/")) return json(404, { success: false, code: "NOT_FOUND", message: "Not found" });
  const path = url.pathname.slice("/api/v1".length);

  try {
    const found = routes().match(method, path);
    if (!found) {
      console.warn(`[demo] no handler for ${method} ${path}`);
      throw new DemoError(404, "NOT_FOUND", "This part of the demo isn't available.");
    }
    const { route, params } = found;

    let user = null;
    if (session && db) {
      user = db.core.users.find((u) => u.user_id === session.userId && !u.deleted_at) ?? null;
    }
    if (!route.public && (!session || !db || !user)) throw unauthenticated();

    const { body, form } = await readBody(init);
    const ctx: Ctx = {
      method,
      path,
      params,
      query: url.searchParams,
      body,
      form,
      headers,
      user: user!,
      db: db!,
      sid: session?.sid ?? "",
      branchScope: (requested) =>
        user?.role_name === "BRANCH_MANAGER" ? user.branch_id : requested && requested !== "all" ? requested : null,
    };
    const result = await route.handler(ctx);
    if (result instanceof Response) return result;
    if (result instanceof WithMessage) return json(200, envelope(result.data, result.message));
    return json(200, envelope(result ?? null));
  } catch (error) {
    if (error instanceof DemoError) return errorResponse(error);
    console.error(`[demo] ${method} ${path} failed`, error);
    return errorResponse(new DemoError(500, "INTERNAL_ERROR", "Something went wrong in the demo."));
  }
}
