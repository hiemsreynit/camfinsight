export const PAGE_SIZE = 10;

export const FINANCE_PAGE_SIZE = 8;
export const RECONCILIATION_PAGE_SIZE = 7;

export function pageSizeFrom(param: string | null | undefined, fallback: number = PAGE_SIZE): number {
  return param !== null && param !== undefined && /^[1-9]\d*$/.test(param) ? Number(param) : fallback;
}

/** `page` clamped to 1 … the last page; a missing or unreadable value is page 1 */
export function pageFrom(param: string | null | undefined, total: number, pageSize: number): number {
  const wanted = param !== null && param !== undefined && /^[1-9]\d*$/.test(param) ? Number(param) : 1;
  return Math.min(wanted, Math.max(1, Math.ceil(total / pageSize)));
}

/** The shape every list helper returns, as a real API would (`data-tables.md`) */
export type Page<T> = { rows: T[]; total: number; page: number; page_size: number };

/** One page of `rows` from the URL's `page` and optional `page_size`, `defaultSize` rows when there is none */
export function paginate<T>(rows: T[], pageParam: string | null, pageSizeParam: string | null, defaultSize: number = PAGE_SIZE): Page<T> {
  const page_size = pageSizeFrom(pageSizeParam, defaultSize);
  const page = pageFrom(pageParam, rows.length, page_size);
  return { rows: rows.slice((page - 1) * page_size, page * page_size), total: rows.length, page, page_size };
}
