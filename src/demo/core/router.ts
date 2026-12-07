import "server-only";

import type { DemoUser } from "../seed/core";
import { DemoError } from "./http";
import type { DemoDb } from "./store";

/** What a demo handler gets for one gateway request. */
export type Ctx = {
  method: string;
  /** The path after `/api/v1`, without the query */
  path: string;
  params: Record<string, string>;
  query: URLSearchParams;
  /** The JSON body, parsed; undefined for none or a form */
  body: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  /** The multipart body, when the request sent a form (file uploads) */
  form: FormData | null;
  headers: Headers;
  /** The signed-in user; null only on public routes */
  user: DemoUser;
  /** This visitor's sandbox; null only on public routes */
  db: DemoDb;
  /** The sandbox id of this session (empty on public routes) */
  sid: string;
  /**
   * The branch a list or figure is limited to: a branch manager's own branch always (the services enforce it),
   * otherwise the requested one, or null for all branches.
   */
  branchScope: (requested?: string | null) => string | null;
};

/**
 * A handler returns the envelope's `data` (wrapped as `{ success, code, message, data }`), a `WithMessage` for a
 * custom message, or a `Response` to send as is (files, server-sent events). It throws `DemoError` to refuse.
 */
export type Handler = (ctx: Ctx) => unknown | Promise<unknown>;

type Route = { method: string; segments: string[]; handler: Handler; public: boolean; statics: number; order: number };

export type RouteOptions = { public?: boolean };

export class Router {
  private routes: Route[] = [];

  private add(method: string, pattern: string, handler: Handler, options: RouteOptions = {}) {
    const segments = pattern.split("/").filter(Boolean);
    this.routes.push({
      method,
      segments,
      handler,
      public: !!options.public,
      statics: segments.filter((s) => !s.startsWith(":")).length,
      order: this.routes.length,
    });
  }

  get = (pattern: string, handler: Handler, options?: RouteOptions) => this.add("GET", pattern, handler, options);
  post = (pattern: string, handler: Handler, options?: RouteOptions) => this.add("POST", pattern, handler, options);
  put = (pattern: string, handler: Handler, options?: RouteOptions) => this.add("PUT", pattern, handler, options);
  patch = (pattern: string, handler: Handler, options?: RouteOptions) => this.add("PATCH", pattern, handler, options);
  delete = (pattern: string, handler: Handler, options?: RouteOptions) => this.add("DELETE", pattern, handler, options);

  /** The best route for a request: the one with the most fixed segments (so `/items/summary` beats `/items/:id`). */
  match(method: string, path: string): { route: Route; params: Record<string, string> } | null {
    const parts = path.split("/").filter(Boolean).map((p) => {
      try {
        return decodeURIComponent(p);
      } catch {
        return p;
      }
    });
    let best: { route: Route; params: Record<string, string> } | null = null;
    for (const route of this.routes) {
      if (route.method !== method || route.segments.length !== parts.length) continue;
      const params: Record<string, string> = {};
      let ok = true;
      for (let i = 0; i < parts.length; i++) {
        const seg = route.segments[i];
        if (seg.startsWith(":")) params[seg.slice(1)] = parts[i];
        else if (seg !== parts[i]) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      if (!best || route.statics > best.route.statics || (route.statics === best.route.statics && route.order < best.route.order)) {
        best = { route, params };
      }
    }
    return best;
  }

  /** Whether some route has this path under another method (for a 405 instead of a 404). */
  hasPath(path: string): boolean {
    return ["GET", "POST", "PUT", "PATCH", "DELETE"].some((m) => this.match(m, path));
  }
}

export const unauthenticated = () => new DemoError(401, "UNAUTHENTICATED", "Your session has ended. Sign in again.");
