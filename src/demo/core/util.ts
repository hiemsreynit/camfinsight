import "server-only";

let counter = 0;

/** A new UUID-shaped id. */
export const newId = (): string => crypto.randomUUID();

/** A stable UUID-shaped id from a label, so seeded records keep their ids across restarts (links stay valid). */
export function stableId(label: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < label.length; i++) {
    const c = label.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0;
  }
  const hex = (n: number) => n.toString(16).padStart(8, "0");
  const a = hex(h1);
  const b = hex(h2);
  const c = hex(Math.imul(h1 ^ h2, 0x27d4eb2d) >>> 0);
  const d = hex(Math.imul(h2 + h1, 0x165667b1) >>> 0);
  return `${a}-${b.slice(0, 4)}-4${b.slice(5, 8)}-a${c.slice(1, 4)}-${c.slice(4)}${d}`;
}

/** A short increasing number for document numbers in this process. */
export const nextCounter = () => ++counter;

/** Deterministic pseudo-random numbers (mulberry32), so the sample data is the same on every start. */
export function rng(seed: number | string) {
  let s = typeof seed === "number" ? seed : [...seed].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => Math.floor(next() * (max - min + 1)) + min,
    float: (min: number, max: number) => next() * (max - min) + min,
    pick: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)],
    chance: (p: number) => next() < p,
  };
}

/** Money rounded half-up to 2 decimals (USD) or 0 (KHR). */
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const round0 = (n: number) => Math.round(n);

// ---- Dates: the sample data is placed relative to today, so it always looks current ----

export const DAY_MS = 86_400_000;

export const now = () => new Date();
export const isoNow = () => new Date().toISOString();

/** ISO timestamp `days` ago (fractional days allowed), at a stable time of day. */
export function daysAgo(days: number, hour = 10, minute = 0): string {
  const d = new Date(Date.now() - Math.floor(days) * DAY_MS);
  d.setUTCHours(hour - 7, minute, 0, 0); // hour is Cambodia time (UTC+7); a negative hour rolls back a day
  return d.toISOString();
}

/** `YYYY-MM-DD` in Cambodia time, `days` ago (negative for the future). */
export function dateAgo(days: number): string {
  const d = new Date(Date.now() + 7 * 3_600_000 - days * DAY_MS);
  return d.toISOString().slice(0, 10);
}

/** `YYYY-MM` for this month (`offset` 0) or `offset` months back. */
export function monthKey(offset = 0): string {
  const d = new Date(Date.now() + 7 * 3_600_000);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - offset);
  return d.toISOString().slice(0, 7);
}

/** First and last day (`YYYY-MM-DD`) of a `YYYY-MM` month. */
export function monthBounds(month: string): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

/** Whole days between `YYYY-MM-DD` (or ISO) `date` and today; positive in the past. */
export function ageInDays(date: string): number {
  return Math.floor((Date.now() - new Date(date.length === 10 ? `${date}T00:00:00+07:00` : date).getTime()) / DAY_MS);
}

/** True when the `YYYY-MM-DD` or ISO date falls inside [from, to] (either bound optional). */
export function inRange(date: string | null | undefined, from?: string | null, to?: string | null): boolean {
  if (!date) return !from && !to;
  const day = date.slice(0, 10);
  if (from && day < from.slice(0, 10)) return false;
  if (to && day > to.slice(0, 10)) return false;
  return true;
}
