/**
 * How many page requests run at once. finance-service takes seconds to answer one 200-row page of transactions, so a
 * business with a few thousand of them waited minutes when the pages were read one after another.
 */
export const PAGE_CONCURRENCY = 6;

/**
 * Reads pages `start` to `count - 1` (the caller has already read the earlier ones, which told it `count`), at most
 * `limit` at a time, and returns them in page order. One failed page fails the whole read: callers refuse partial lists.
 */
export async function fetchRemainingPages<P>(
  count: number,
  fetchPage: (page: number) => Promise<P>,
  { start = 1, limit = PAGE_CONCURRENCY }: { start?: number; limit?: number } = {},
): Promise<P[]> {
  const pages: P[] = new Array(Math.max(0, count - start));
  let next = start;
  const worker = async () => {
    while (next < count) {
      const page = next++;
      pages[page - start] = await fetchPage(page);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, pages.length) }, worker));
  return pages;
}
