import { fill, relativeTimes } from "./content";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function relativeTime(value: string, now: string = new Date().toISOString()): string {
  const elapsed = Math.max(0, Date.parse(now) - Date.parse(value));
  if (elapsed < MINUTE) return relativeTimes.justNow;
  if (elapsed < HOUR) return fill(relativeTimes.minutes, { count: Math.floor(elapsed / MINUTE) });
  if (elapsed < DAY) return fill(relativeTimes.hours, { count: Math.floor(elapsed / HOUR) });
  return fill(relativeTimes.days, { count: Math.floor(elapsed / DAY) });
}
