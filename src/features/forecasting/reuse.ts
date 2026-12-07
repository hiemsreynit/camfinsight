/**
 * Server actions run one after another, so a second identical call waits behind every other action on the page.
 * React's development Strict Mode mounts each screen twice and would ask twice; a call made again within a second
 * shares the first one's answer instead. Anything later (a retry, a new range, a saved budget) asks again.
 */
const inFlight = new Map<string, { at: number; promise: Promise<unknown> }>();
const SHARE_MS = 1000;

export function shared<T>(key: string, call: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const found = inFlight.get(key);
  if (found && now - found.at < SHARE_MS) return found.promise as Promise<T>;
  const promise = call();
  inFlight.set(key, { at: now, promise });
  return promise;
}
