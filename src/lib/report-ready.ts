export type ReportReady = {
  /** Whose bell gets the row: the user who started the run */
  user_id: string;
  /** The report's branch, or null for All branches */
  branch_id: string | null;
  report_month: string;
  is_complete: boolean;
};

const listeners = new Set<(event: ReportReady) => void>();

/** Calls `listener` when a report is ready; returns the way to stop */
export function onReportReady(listener: (event: ReportReady) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function announceReportReady(event: ReportReady) {
  listeners.forEach((listener) => listener(event));
}
