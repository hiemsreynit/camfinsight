import "server-only";

/** A refusal from a demo handler: becomes `{ success: false, code, message, data }` with this HTTP status. */
export class DemoError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly data?: unknown,
  ) {
    super(message);
    this.name = "DemoError";
  }
}

export const notFound = (what = "Record") => new DemoError(404, "NOT_FOUND", `${what} not found.`);
export const invalid = (message: string, fields?: Record<string, string>) =>
  new DemoError(400, "VALIDATION_FAILED", message, fields);
export const forbidden = (message = "You don't have access to this.") => new DemoError(403, "FORBIDDEN", message);
export const conflict = (code: string, message: string) => new DemoError(409, code, message);

/** A handler result that carries the envelope's own `message` (e.g. "Receipt saved") next to the data. */
export class WithMessage<T> {
  constructor(
    readonly data: T,
    readonly message: string,
  ) {}
}
export const withMessage = <T>(data: T, message: string) => new WithMessage(data, message);

export const envelope = (data: unknown, message = "OK") => ({ success: true, code: "SUCCESS", message, data });

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export const errorResponse = (error: DemoError) =>
  json(error.status, { success: false, code: error.code, message: error.message, data: error.data ?? null });

/** Spring-style page `{ items, page, size, total_elements, total_pages }`, page 0-based. */
export type Page<T> = { items: T[]; page: number; size: number; total_elements: number; total_pages: number };

export function paginate<T>(rows: T[], query: URLSearchParams, { defaultSize = 20, oneBased = false } = {}): Page<T> {
  const size = Math.max(1, Math.min(500, Number(query.get("size") ?? query.get("limit") ?? defaultSize) || defaultSize));
  const rawPage = Number(query.get("page") ?? (oneBased ? 1 : 0)) || 0;
  const page = Math.max(0, oneBased ? rawPage - 1 : rawPage);
  const start = page * size;
  return {
    items: rows.slice(start, start + size),
    page: oneBased ? page + 1 : page,
    size,
    total_elements: rows.length,
    total_pages: Math.max(1, Math.ceil(rows.length / size)),
  };
}

/** Sorts by `sort=field,asc|desc` (Spring style, repeatable); rows without that field keep their order. */
export function sortRows<T>(rows: T[], query: URLSearchParams, fallback?: string): T[] {
  const specs = query.getAll("sort").filter(Boolean);
  if (specs.length === 0 && fallback) specs.push(fallback);
  if (specs.length === 0) return rows;
  const out = [...rows];
  for (const spec of [...specs].reverse()) {
    const [field, dir = "asc"] = spec.split(",");
    const sign = dir.toLowerCase() === "desc" ? -1 : 1;
    out.sort((a, b) => {
      const x = (a as Record<string, unknown>)[field];
      const y = (b as Record<string, unknown>)[field];
      if (x === y) return 0;
      if (x === undefined || x === null) return 1;
      if (y === undefined || y === null) return -1;
      return (x > y ? 1 : -1) * sign;
    });
  }
  return out;
}

/** Case-insensitive "contains" over the given fields; an empty search keeps every row. */
export function search<T>(rows: T[], term: string | null | undefined, fields: (keyof T)[]): T[] {
  const needle = (term ?? "").trim().toLowerCase();
  if (!needle) return rows;
  return rows.filter((row) => fields.some((field) => String(row[field] ?? "").toLowerCase().includes(needle)));
}
