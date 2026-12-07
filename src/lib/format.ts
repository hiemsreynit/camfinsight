const ZONE = "Asia/Phnom_Penh";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

const parts = new Intl.DateTimeFormat("en-GB", {
  timeZone: ZONE,
  day: "numeric",
  month: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function parseSafeDate(value: string | number | Date | null | undefined): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

function read(value: string | number | Date | null | undefined): Record<string, string> {
  const d = parseSafeDate(value);
  if (!d) {
    return { day: "-", month: "-", year: "-", hour: "--", minute: "--" };
  }
  const found: Record<string, string> = {};
  for (const part of parts.formatToParts(d)) found[part.type] = part.value;
  found.month = MONTHS[Number(found.month) - 1] ?? found.month ?? "-";
  found.day = String(Number(found.day)); // the numeric pattern may pad it
  return found;
}

/** `31 Oct 2026` */
export function formatDate(value: string | number | Date | null | undefined): string {
  if (!value) return "-";
  const p = read(value);
  if (p.day === "-" || p.month === "-" || p.year === "-") return "-";
  return `${p.day} ${p.month} ${p.year}`;
}

/** `1 Nov 2026, 17:00` */
export function formatDateTime(value: string | number | Date | null | undefined): string {
  if (!value) return "-";
  const p = read(value);
  if (p.day === "-" || p.month === "-" || p.year === "-") return "-";
  return `${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute}`;
}

export function formatDayMonth(value: string | number | Date | null | undefined): string {
  if (!value) return "-";
  const p = read(value);
  if (p.day === "-" || p.month === "-") return "-";
  return `${p.day} ${p.month}`;
}

export function formatTime(value: string | number | Date | null | undefined): string {
  if (!value) return "--:--";
  const p = read(value);
  return `${p.hour}:${p.minute}`;
}

export function formatDateRange(from: string | number | Date, to: string | number | Date): string {
  const a = read(from);
  const b = read(to);
  if (a.year !== b.year) return `${formatDate(from)} – ${formatDate(to)}`;
  if (a.month === b.month) return a.day === b.day ? formatDate(from) : `${a.day}–${b.day} ${b.month} ${b.year}`;
  const wholeMonths = a.day === "1" && Number(b.day) >= 28;
  return wholeMonths ? `${a.month}–${b.month} ${b.year}` : `${a.day} ${a.month} – ${b.day} ${b.month} ${b.year}`;
}

/** A whole number with its thousands: `4,100` */
export function formatWhole(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
}

/** A signed number for a change: `+6.2` or `−1.6` (a real minus sign), `digits` decimals */
export function formatSigned(value: number, digits = 1): string {
  return `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(digits)}`;
}

const quantity = new Intl.NumberFormat("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 3 });

/** A stock quantity: up to 3 decimals, thousands apart, and a real minus sign: `1,250.5`, `−2` */
export function formatQuantity(value: number): string {
  return quantity.format(value).replace("-", "−");
}

/** A change of stock: `+20` or `−6` (a real minus sign); a change of 0 is `0` */
export function formatQuantityChange(value: number): string {
  if (value === 0) return "0";
  return `${value > 0 ? "+" : "−"}${quantity.format(Math.abs(value))}`;
}

const day = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" });

export function phnomPenhDay(value: string | number | Date): string {
  const found: Record<string, string> = {};
  for (const part of day.formatToParts(new Date(value))) found[part.type] = part.value;
  return `${found.year}-${found.month}-${found.day}`;
}

const list = new Intl.ListFormat("en-US", { style: "long", type: "conjunction" });

export function formatList(values: string[]): string {
  return list.format(values);
}

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

export function phnomPenhMonth(value: string | number | Date): string {
  return phnomPenhDay(value).slice(0, 7);
}

export function formatMonth(month: string): string {
  return `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
}

/** `Oct 2026` */
export function formatMonthShort(month: string): string {
  return `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
}

const DAY_MS = 86_400_000;

export function dayDifference(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export function lastDayOf(month: string): string {
  const year = Number(month.slice(0, 4));
  const index = Number(month.slice(5, 7));
  return new Date(Date.UTC(year, index, 0)).toISOString().slice(0, 10);
}

export function previousMonth(month: string): string {
  return addDays(`${month}-01`, -1).slice(0, 7);
}

export function formatDay(day: string): string {
  return formatDate(`${day}T12:00:00+07:00`);
}
