/**
 * Where a browser can open a stored file. Files are signed for the storage's own host (e.g. rustfs:9000), which only
 * the servers can reach, so such links are read through this app's `/api/storage` proxy. Pure: no env, no requests.
 */

/** `/api/storage/...` for a link the browser cannot open itself; the link unchanged otherwise; null for nothing */
export function storageProxyPath(url: string | null | undefined, gateway: string, storageInternal: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  if (gateway && trimmed.startsWith(`${gateway}/`)) {
    return `/api/storage${trimmed.slice(gateway.length)}`;
  }

  // Matched by host, not by the whole origin: seen live, links came back as https://rustfs:9000/... while the storage
  // is http://rustfs:9000. A host with no dot (a cluster service name) is never reachable from a browser either.
  const link = absoluteUrl(trimmed);
  if (link && (link.host === absoluteUrl(storageInternal)?.host || isClusterHost(link.hostname))) {
    return `/api/storage${link.pathname}${link.search}`;
  }

  return trimmed;
}

function absoluteUrl(value: string): URL | null {
  if (!/^https?:\/\//i.test(value)) return null;
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

const isClusterHost = (hostname: string) => !hostname.includes(".") && hostname !== "localhost" && !hostname.startsWith("[");
