export const RESTORE_DAYS = 30;

/** The deletion day plus the grace period, as an ISO string */
export function closesOn(deleted_at: string): string {
  return new Date(Date.parse(deleted_at) + RESTORE_DAYS * 86_400_000).toISOString();
}
