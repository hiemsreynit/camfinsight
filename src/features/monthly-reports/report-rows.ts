import { flipKey, reportKey } from "./checks";
import { isReportMonth } from "./figures";
import type { ReportScope } from "./scope";
import { type CheckId, type ReportMonth, type ReportStatus, type ScopeKey } from "./types";

export type Version = {
  report_id?: string;
  version: number;
  month: ReportMonth;
  scope: ScopeKey;
  status: ReportStatus;
  missing: number | null;
  generated_at: string;
  generated_by?: string;
  checks_passed: number | null;
  checks_total: number | null;
  missing_items?: string[] | null;
  details_loaded?: boolean;
  included: string[];
  variant: boolean;
  backend_id?: string;
  ai_report_id?: string;
  markdown?: string;
};

export type ReportRows = {
  versions: Record<string, Version[]>;
  flips: string[];
  added: Record<string, number>;
};

const pad = (value: number) => String(value).padStart(2, "0");

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

export function stampOf(iso: string): { date: string; time: string } {
  // A stamp with a zone ("…Z" from the services, "+07:00" from nowIso) is shown in Phnom Penh time (UTC+7)
  if (/(Z|[+-]\d{2}:?\d{2})$/.test(iso)) {
    const at = Date.parse(iso);
    if (!Number.isNaN(at)) {
      const local = new Date(at + 7 * 60 * 60 * 1000);
      return {
        date: `${local.getUTCDate()} ${MONTHS[local.getUTCMonth()]} ${local.getUTCFullYear()}`,
        time: `${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}`,
      };
    }
  }
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (match) {
    return { date: `${Number(match[3])} ${MONTHS[Number(match[2]) - 1]} ${Number(match[1])}`, time: `${match[4]}:${match[5]}` };
  }
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return { date: "—", time: "—" };
  return { date: `${parsed.getDate()} ${MONTHS[parsed.getMonth()]} ${parsed.getFullYear()}`, time: `${pad(parsed.getHours())}:${pad(parsed.getMinutes())}` };
}

export function nowIso(now = new Date()): string {
  const offset = -now.getTimezoneOffset();
  const sign = offset >= 0 ? "+" : "-";
  const minutes = Math.abs(offset);
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}${sign}${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

export function monthClosedAt(_month: ReportMonth, generatedAt: string | null): { date: string; time: string } {
  if (!generatedAt) return { date: "—", time: "—" };
  const stamp = stampOf(generatedAt);
  const [hours, minutes] = stamp.time.split(":").map(Number);
  const total = (hours * 60 + minutes - 5 + 24 * 60) % (24 * 60);
  return { date: stamp.date, time: `${pad(Math.floor(total / 60))}:${pad(total % 60)}` };
}

export function emptyReportRows(): ReportRows {
  return { versions: {}, flips: [], added: {} };
}

export function versionsFor(rows: ReportRows, month: ReportMonth, scope: ScopeKey): Version[] {
  return rows.versions[reportKey(month, scope)] ?? [];
}

export function latestVersion(rows: ReportRows, month: ReportMonth, scope: ScopeKey): Version | null {
  return versionsFor(rows, month, scope)[0] ?? null;
}

export function versionByNumber(rows: ReportRows, month: ReportMonth, scope: ScopeKey, number: number | null): Version | null {
  const list = versionsFor(rows, month, scope);
  if (list.length === 0) return null;
  if (number === null) return list[0];
  return list.find((entry) => entry.version === number) ?? list[0];
}

export function flipCheck(rows: ReportRows, month: ReportMonth, scope: ScopeKey, check_id: CheckId): ReportRows {
  const key = flipKey(month, scope, check_id);
  if (rows.flips.includes(key)) return rows;
  return { ...rows, flips: [...rows.flips, key] };
}

export const flipCheckIn = flipCheck;

export function reportsFor(rows: ReportRows, scope: ReportScope | null): Version[] {
  if (!scope || scope.key === null) return [];
  return Object.values(rows.versions)
    .flat()
    .filter((entry) => entry.scope === scope.key)
    .sort((a, b) => b.month.localeCompare(a.month) || b.version - a.version);
}

export function latestComplete(reports: Version[]): Version | null {
  return reports.find((entry) => entry.status === "COMPLETE") ?? null;
}

export type ReportLookup =
  | { kind: "no_reports" }
  | { kind: "invalid_month" }
  | { kind: "missing"; month?: ReportMonth; scope?: ScopeKey }
  | { kind: "ok"; report: Version; latest: Version; versions: Version[] };

export function reportFor(rows: ReportRows, month: string, scope: ReportScope | null, version?: number | null): ReportLookup {
  if (!scope || scope.kind === "none" || scope.key === null) return { kind: "no_reports" };
  if (!isReportMonth(month)) return { kind: "invalid_month" };
  const reportMonth = month as ReportMonth;
  const list = versionsFor(rows, reportMonth, scope.key);
  const report = versionByNumber(rows, reportMonth, scope.key, version ?? null);
  if (!report) return { kind: "missing", month: reportMonth, scope: scope.key };
  return { kind: "ok", report, latest: list[0], versions: list };
}

export const sameScope = (a: ScopeKey | null, b: ScopeKey | null) => a !== null && a === b;

export function pendingFlips(rows: ReportRows, version: Version): CheckId[] {
  const prefix = `${version.month}|${version.scope}|`;
  const included = new Set(version.included);
  return rows.flips.filter((key) => key.startsWith(prefix) && !included.has(key)).map((key) => key.slice(prefix.length) as CheckId);
}

export function appendGeneratedVersion(
  rows: ReportRows,
  {
    month,
    scope,
    generated_by,
    generated_at = nowIso(),
    backend_id,
    ai_report_id,
    markdown,
    missing_items,
    statusOverride,
    missingOverride,
  }: {
    month: ReportMonth;
    scope: ScopeKey;
    generated_by: string;
    generated_at?: string;
    backend_id?: string;
    ai_report_id?: string;
    markdown?: string;
    missing_items: string[];
    statusOverride?: ReportStatus;
    missingOverride?: number;
  },
): { rows: ReportRows; version: Version } {
  const key = reportKey(month, scope);
  const existing = rows.versions[key] ?? [];
  const nextNumber = (existing[0]?.version ?? 0) + 1;
  const status = statusOverride ?? "INCOMPLETE";
  const missing = missingOverride ?? (status === "COMPLETE" ? 0 : missing_items.length);
  const included: string[] = [];
  const version: Version = {
    report_id: backend_id,
    version: nextNumber,
    month,
    scope,
    status,
    missing,
    generated_at,
    generated_by,
    checks_passed: null,
    checks_total: null,
    missing_items,
    details_loaded: true,
    included,
    variant: false,
    backend_id,
    ai_report_id,
    markdown,
  };
  return {
    version,
    rows: { ...rows, versions: { ...rows.versions, [key]: [version, ...existing] } },
  };
}

export function upsertBackendVersion(
  rows: ReportRows,
  version: Version,
): ReportRows {
  const key = reportKey(version.month, version.scope);
  const existing = rows.versions[key] ?? [];
  const idx = existing.findIndex((v) => (version.backend_id && v.backend_id === version.backend_id) || (version.report_id && v.report_id === version.report_id));
  if (idx >= 0) {
    const updated = [...existing];
    updated[idx] = { ...updated[idx], ...version };
    return { ...rows, versions: { ...rows.versions, [key]: updated } };
  }
  const nextNumber = (existing[0]?.version ?? 0) + 1;
  const inserted: Version = { ...version, version: nextNumber };
  return { ...rows, versions: { ...rows.versions, [key]: [inserted, ...existing] } };
}
