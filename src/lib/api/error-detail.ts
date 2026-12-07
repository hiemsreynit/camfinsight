/** FastAPI's `detail` as one readable sentence: a string as is, a validation list as its first message.
    Without this, a list reached the screen as "[object Object]". */
export function readableDetail(detail: unknown): string | undefined {
  if (typeof detail === "string") return detail;
  if (!Array.isArray(detail)) return undefined;
  const first = detail.find((item): item is { msg: string } => typeof item === "object" && item !== null && typeof (item as { msg?: unknown }).msg === "string");
  return first ? first.msg.replace(/^Value error,\s*/i, "") : undefined;
}
