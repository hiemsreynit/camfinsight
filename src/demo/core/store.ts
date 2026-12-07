import "server-only";

import { type CoreData, seedCore } from "../seed/core";

/**
 * Every visitor gets a private sandbox: their own copy of the sample data, made at sign-in and kept in memory.
 * What they change stays in their sandbox until it is dropped (idle too long, or the server restarts), and is never
 * seen by other visitors.
 *
 * The map lives on globalThis: Next bundles the proxy and the app separately, and both must see the same sandboxes.
 */

export type DemoDb = {
  core: CoreData;
  /** Each domain module's own records, made on first use (see `domainState`) */
  domains: Map<string, unknown>;
};

type Sandbox = { db: DemoDb; touched: number };

const IDLE_MS = 6 * 60 * 60 * 1000;
const MAX_SANDBOXES = 300;

type DemoGlobal = { sandboxes: Map<string, Sandbox> };
const holder = globalThis as typeof globalThis & { __camfinsightDemo?: DemoGlobal };
const state = (holder.__camfinsightDemo ??= { sandboxes: new Map() });

export const newDb = (): DemoDb => ({ core: seedCore(), domains: new Map() });

/** The sandbox of a session id; a fresh one when it is new or was dropped (the visitor just sees the sample data again). */
export function sandbox(sid: string): DemoDb {
  const found = state.sandboxes.get(sid);
  const at = Date.now();
  if (found) {
    found.touched = at;
    return found.db;
  }
  for (const [key, box] of state.sandboxes) {
    if (at - box.touched > IDLE_MS) state.sandboxes.delete(key);
  }
  if (state.sandboxes.size >= MAX_SANDBOXES) {
    const oldest = [...state.sandboxes.entries()].sort((a, b) => a[1].touched - b[1].touched)[0];
    if (oldest) state.sandboxes.delete(oldest[0]);
  }
  const db = newDb();
  state.sandboxes.set(sid, { db, touched: at });
  return db;
}

export const dropSandbox = (sid: string) => state.sandboxes.delete(sid);

/**
 * A domain's records in this sandbox, seeded on first use. The seed may read `db.core` and other domains' state.
 * Keep the key unique per module (e.g. "sales", "banking").
 */
export function domainState<T>(db: DemoDb, key: string, seed: (db: DemoDb) => T): T {
  if (!db.domains.has(key)) db.domains.set(key, seed(db));
  return db.domains.get(key) as T;
}
