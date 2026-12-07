import { usdToKhr } from "@/lib/money";
import { axisTicks, compactMoney } from "../figures";
import { exportDialog as t, fill } from "../content";
import { PAGE_HEIGHT, PAGE_WIDTH, normalize, textWidth, wrapText, type DrawOp, type PageModel, type Rgb } from "./writer";

export type PdfCurrency = "USD" | "KHR" | "Both";

export type PdfSections = { summary: boolean; charts: boolean; cash: boolean; receivables: boolean; insights: boolean };

export type PdfModel = {
  business: string;
  /** "All branches" or the branch's name */
  scopeLabel: string;
  currency: PdfCurrency;
  /** KHR per USD */
  rate: number;
  /** "October 2026 report" */
  title: string;
  incomplete: boolean;
  /** "31 Oct 2026, 19:04": the version on screen */
  generated: string;
  /** Checks that hadn't passed, for "{n} missing item listed on page {last}" */
  missing: number | null;
  sections: PdfSections;
  kpis: { label: string; usd: number | null; text: string | null; change: string }[];
  summary: { changed: string; why: string; next: string; source: string; values: Record<string, number> };
  months: { label: string; revenue: number; expenses: number }[];
  monthsTitle: string;
  daily: { day: number; revenue: number; expenses: number }[];
  dailyTitle: string;
  cash: {
    title: string;
    closing: number;
    opening: number;
    inflows: number;
    outflows: number;
    accounts: { name: string; type: string; branch: string; balance: string; usd: number; status: string }[];
    total: number;
    totalLine: string;
    note: string;
  };
  receivables: { receivables: number; receivablesOverdue: number; payables: number; payablesOverdue: number; note: string };
  insights: { group: string; title: string; text: string; source: string; values: Record<string, number> }[];
  completeness: {
    status: string;
    checks: string;
    missing: { title: string; text: string }[];
    passed: { title: string; text: string }[];
  };
};

// ---- Amounts ----------------------------------------------------------------------------------------------------
const group = (n: number) => Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 });

/** Whole dollars omit cents; fractional cents are shown when nonzero */
function dollars(usd: number): string {
  const cents = Math.round(Math.abs(usd) * 100);
  const whole = Math.floor(cents / 100);
  const rest = cents % 100;
  const sign = usd < 0 && cents !== 0 ? "-" : "";
  return `${sign}$${group(whole)}${rest === 0 ? "" : `.${String(rest).padStart(2, "0")}`}`;
}

const riel = (usd: number, rate: number): string => {
  const value = usdToKhr(usd, rate);
  return `${value < 0 ? "-" : ""}KHR ${group(value)}`;
};

export const pdfOwn = (amount: number, currency: "USD" | "KHR"): string => (currency === "USD" ? dollars(amount) : `${amount < 0 ? "-" : ""}KHR ${group(amount)}`);

export function pdfAmount(usd: number, currency: PdfCurrency, rate: number): string {
  if (currency === "USD") return dollars(usd);
  if (currency === "KHR") return riel(usd, rate);
  return `${dollars(usd)} (${riel(usd, rate)})`;
}

/** Fills `{name}` placeholders with amounts in the chosen currency; a `_whole` name is a figure the frame draws with no cents */
export function fillAmounts(template: string, values: Record<string, number>, currency: PdfCurrency, rate: number): string {
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => (name in values ? pdfAmount(values[name], currency, rate) : whole));
}

// ---- Layout ------------------------------------------------------------------------------------------------------
const INK: Rgb = [0.1, 0.11, 0.14];
const MUTED: Rgb = [0.42, 0.45, 0.5];
const PRIMARY: Rgb = [0.11, 0.25, 0.75];
const RED: Rgb = [0.78, 0.1, 0.12];
const GREEN: Rgb = [0.08, 0.5, 0.28];
const AMBER: Rgb = [0.7, 0.42, 0.0];
const ORANGE: Rgb = [0.93, 0.48, 0.1];
const FILL: Rgb = [0.95, 0.96, 0.98];
const BORDER: Rgb = [0.84, 0.86, 0.9];

const MARGIN = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const HEADER_HEIGHT = 92;
const KHR_LABEL_HEIGHT = 24;
const FOOTER_TOP = PAGE_HEIGHT - 42;
const BOTTOM = FOOTER_TOP - 10;

type Column = { title: string; width: number; align?: "left" | "right" };
type Row = { cells: string[]; bold?: boolean; fill?: Rgb; colors?: (Rgb | undefined)[] };

class Flow {
  pages: DrawOp[][] = [];
  y = 0;
  top: number;
  constructor(top: number) {
    this.top = top;
    this.newPage();
  }
  newPage() {
    this.pages.push([]);
    this.y = this.top;
  }
  get ops(): DrawOp[] {
    return this.pages[this.pages.length - 1];
  }
  get page(): number {
    return this.pages.length;
  }
  ensure(height: number) {
    if (this.y + height > BOTTOM) this.newPage();
  }
  text(x: number, y: number, s: string, size: number, bold = false, color: Rgb = INK, align: "left" | "right" = "left", width = 0) {
    // Text is normalized here, so the preview and the file both draw what the standard fonts can print
    const text = normalize(s);
    const left = align === "right" ? x + width - textWidth(text, size, bold) : x;
    this.ops.push({ k: "text", x: left, y: y + size, s: text, size, bold, color });
  }
  /** A paragraph of wrapped lines, one line at a time so it can run onto the next page */
  paragraph(s: string, { size = 9, bold = false, color = INK, indent = 0, width = CONTENT_WIDTH, gap = 4 } = {}) {
    const lh = size * 1.4;
    for (const line of wrapText(s, size, bold, width - indent)) {
      this.ensure(lh);
      this.text(MARGIN + indent, this.y, line, size, bold, color);
      this.y += lh;
    }
    this.y += gap;
  }
  /** `need` is the room the heading and the first thing under it need, so a heading never ends a page alone */
  heading(s: string, need = 96) {
    this.ensure(need);
    this.y += 6;
    this.text(MARGIN, this.y, s, 12, true, INK);
    this.y += 16;
    this.ops.push({ k: "line", x1: MARGIN, y1: this.y, x2: MARGIN + CONTENT_WIDTH, y2: this.y, w: 0.6, color: BORDER });
    this.y += 8;
  }
  sub(s: string) {
    this.ensure(22);
    this.text(MARGIN, this.y, s, 10, true, INK);
    this.y += 16;
  }
  /** A table whose header repeats on each page and whose cells wrap; a row never splits across pages */
  table(columns: Column[], rows: Row[]) {
    const size = 8.5;
    const lh = size * 1.35;
    const widths = columns.map((column) => column.width);
    const drawHeader = () => {
      this.ensure(22);
      this.ops.push({ k: "rect", x: MARGIN, y: this.y, w: CONTENT_WIDTH, h: 18, fill: FILL });
      let x = MARGIN;
      columns.forEach((column, index) => {
        this.text(x + 4, this.y + 4, column.title, size, true, MUTED, column.align === "right" ? "right" : "left", widths[index] - 8);
        x += widths[index];
      });
      this.y += 20;
    };
    drawHeader();
    for (const row of rows) {
      const lines = row.cells.map((cell, index) => wrapText(cell, size, row.bold ?? false, widths[index] - 8));
      const height = Math.max(...lines.map((entry) => entry.length)) * lh + 6;
      if (this.y + height > BOTTOM) {
        this.newPage();
        drawHeader();
      }
      if (row.fill) this.ops.push({ k: "rect", x: MARGIN, y: this.y, w: CONTENT_WIDTH, h: height, fill: row.fill });
      let x = MARGIN;
      lines.forEach((entry, index) => {
        entry.forEach((line, n) => this.text(x + 4, this.y + 3 + n * lh, line, size, row.bold ?? false, row.colors?.[index] ?? INK, columns[index].align === "right" ? "right" : "left", widths[index] - 8));
        x += widths[index];
      });
      this.y += height;
      this.ops.push({ k: "line", x1: MARGIN, y1: this.y, x2: MARGIN + CONTENT_WIDTH, y2: this.y, w: 0.4, color: BORDER });
    }
    this.y += 8;
  }
}

function kpiBoxes(flow: Flow, model: PdfModel) {
  const gap = 8;
  const width = (CONTENT_WIDTH - gap * 3) / 4;
  const boxes = model.kpis.map((kpi) => {
    const value = kpi.text ?? (kpi.usd === null ? "Unavailable" : pdfAmount(kpi.usd, model.currency, model.rate));
    return { kpi, value: wrapText(value, 10.5, true, width - 12) };
  });
  const height = 34 + Math.max(...boxes.map((box) => box.value.length)) * 13 + 12;
  flow.ensure(height);
  boxes.forEach((box, index) => {
    const x = MARGIN + index * (width + gap);
    flow.ops.push({ k: "rect", x, y: flow.y, w: width, h: height, fill: [1, 1, 1], stroke: BORDER, lw: 0.6 });
    flow.text(x + 6, flow.y + 6, box.kpi.label, 8.5, false, MUTED);
    box.value.forEach((line, n) => flow.text(x + 6, flow.y + 20 + n * 13, line, 10.5, true, INK));
    flow.text(x + 6, flow.y + height - 16, box.kpi.change, 8, false, MUTED);
  });
  flow.y += height + 10;
}

/** Eight months of revenue and expenses as bars, as the frame draws them */
function barChart(flow: Flow, model: PdfModel) {
  const height = 150;
  flow.sub(model.monthsTitle);
  if (model.months.length === 0) {
    flow.paragraph("Chart data is unavailable from the monthly report API.", { color: MUTED });
    return;
  }
  flow.ensure(height + 34);
  const left = MARGIN + 58;
  const width = CONTENT_WIDTH - 58;
  const top = flow.y;
  const ticks = axisTicks(Math.max(...model.months.map((month) => Math.max(month.revenue, month.expenses))));
  const peak = ticks[ticks.length - 1] || 1;
  ticks.forEach((tick) => {
    const y = top + height - (tick / peak) * height;
    flow.ops.push({ k: "line", x1: left, y1: y, x2: left + width, y2: y, w: 0.4, color: BORDER });
    flow.text(MARGIN, y - 4, compactMoney(tick, model.currency === "KHR" ? "KHR" : "USD", model.rate), 7.5, false, MUTED, "right", 52);
  });
  const slot = width / model.months.length;
  model.months.forEach((month, index) => {
    const x = left + index * slot + slot * 0.15;
    const barWidth = slot * 0.3;
    for (const [n, value, color] of [[0, month.revenue, PRIMARY], [1, month.expenses, ORANGE]] as const) {
      const barHeight = (value / peak) * height;
      flow.ops.push({ k: "rect", x: x + n * barWidth, y: top + height - barHeight, w: barWidth - 1, h: barHeight, fill: color });
    }
    flow.text(left + index * slot + (slot - textWidth(month.label, 8)) / 2, top + height + 4, month.label, 8, false, MUTED);
  });
  flow.y = top + height + 18;
  legend(flow);
}

function legend(flow: Flow) {
  flow.ops.push({ k: "rect", x: MARGIN + 58, y: flow.y + 1, w: 8, h: 8, fill: PRIMARY });
  flow.text(MARGIN + 70, flow.y, "Revenue", 8, false, MUTED);
  flow.ops.push({ k: "rect", x: MARGIN + 120, y: flow.y + 1, w: 8, h: 8, fill: ORANGE });
  flow.text(MARGIN + 132, flow.y, "Expenses", 8, false, MUTED);
  flow.y += 16;
}

/** The daily revenue and expenses as two vector lines, not a screenshot */
function lineChart(flow: Flow, model: PdfModel) {
  const height = 130;
  flow.sub(model.dailyTitle);
  if (model.daily.length < 2) {
    flow.paragraph("Daily chart data is unavailable from the monthly report API.", { color: MUTED });
    return;
  }
  flow.ensure(height + 34);
  const left = MARGIN + 58;
  const width = CONTENT_WIDTH - 58;
  const top = flow.y;
  const ticks = axisTicks(Math.max(...model.daily.map((point) => Math.max(point.revenue, point.expenses))));
  const peak = ticks[ticks.length - 1] || 1;
  ticks.forEach((tick) => {
    const y = top + height - (tick / peak) * height;
    flow.ops.push({ k: "line", x1: left, y1: y, x2: left + width, y2: y, w: 0.4, color: BORDER });
    flow.text(MARGIN, y - 4, compactMoney(tick, model.currency === "KHR" ? "KHR" : "USD", model.rate), 7.5, false, MUTED, "right", 52);
  });
  const step = width / (model.daily.length - 1);
  const draw = (pick: (point: PdfModel["daily"][number]) => number, color: Rgb) => {
    model.daily.forEach((point, index) => {
      if (index === 0) return;
      const before = model.daily[index - 1];
      flow.ops.push({ k: "line", x1: left + (index - 1) * step, y1: top + height - (pick(before) / peak) * height, x2: left + index * step, y2: top + height - (pick(point) / peak) * height, w: 1.1, color });
    });
  };
  draw((point) => point.revenue, PRIMARY);
  draw((point) => point.expenses, ORANGE);
  model.daily.forEach((point, index) => {
    if (point.day === 1 || point.day % 5 === 0 || index === model.daily.length - 1) flow.text(left + index * step - 6, top + height + 4, String(point.day), 7.5, false, MUTED);
  });
  flow.y = top + height + 18;
  legend(flow);
}

export function layoutDocument(model: PdfModel): PageModel[] {
  const khr = model.currency !== "USD";
  const flow = new Flow(HEADER_HEIGHT + (khr ? KHR_LABEL_HEIGHT : 0));
  const { sections, currency, rate } = model;
  const money = (usd: number) => pdfAmount(usd, currency, rate);

  if (sections.summary) {
    flow.heading("Summary");
    kpiBoxes(flow, model);
    const text = (template: string) => fillAmounts(template, model.summary.values, currency, rate);
    // Only the parts the AI wrote; with none, one line says so rather than three empty headings
    const parts = ([["What changed", model.summary.changed], ["Why", model.summary.why], ["What to do next", model.summary.next]] as const).filter(([, body]) => body.trim() !== "");
    if (parts.length === 0) flow.paragraph("The AI summary isn't available for this report. Regenerate the report to try again.", { color: MUTED });
    for (const [label, body] of parts) flow.paragraph(`${label}: ${text(body)}`);
    flow.paragraph(model.summary.source, { size: 8, color: MUTED });
  }

  if (sections.charts) {
    flow.heading("Charts");
    barChart(flow, model);
    lineChart(flow, model);
  }

  if (sections.cash) {
    flow.heading(model.cash.title);
    flow.table(
      [{ title: "Closing cash", width: CONTENT_WIDTH / 4, align: "right" }, { title: "Opening cash", width: CONTENT_WIDTH / 4, align: "right" }, { title: "Cash inflows", width: CONTENT_WIDTH / 4, align: "right" }, { title: "Cash outflows", width: CONTENT_WIDTH / 4, align: "right" }],
      [{ cells: [money(model.cash.closing), money(model.cash.opening), money(model.cash.inflows), money(model.cash.outflows)] }],
    );
    flow.sub("Cash by account");
    if (model.cash.accounts.length > 0) {
      flow.table(
        [
          { title: "Account", width: 128 },
          { title: "Type", width: 70 },
          { title: "Branch", width: 70 },
          { title: "Recorded balance", width: 100, align: "right" },
          { title: "USD equivalent", width: 70, align: "right" },
          { title: "Status", width: CONTENT_WIDTH - 438 },
        ],
        model.cash.accounts.map((account): Row => ({ cells: [account.name, account.type, account.branch, account.balance, dollars(account.usd), account.status] })),
      );
    } else {
      flow.paragraph(model.cash.totalLine, { color: MUTED });
    }
    flow.paragraph(model.cash.note, { size: 8, color: MUTED });
  }

  if (sections.receivables) {
    flow.heading("Receivables & payables");
    flow.table(
      [{ title: "Receivables outstanding", width: CONTENT_WIDTH / 4, align: "right" }, { title: "Receivables overdue", width: CONTENT_WIDTH / 4, align: "right" }, { title: "Payables outstanding", width: CONTENT_WIDTH / 4, align: "right" }, { title: "Payables overdue", width: CONTENT_WIDTH / 4, align: "right" }],
      [{ cells: [money(model.receivables.receivables), money(model.receivables.receivablesOverdue), money(model.receivables.payables), money(model.receivables.payablesOverdue)] }],
    );
    flow.paragraph(model.receivables.note, { size: 8, color: MUTED });
  }

  if (sections.insights) {
    flow.heading("AI insights");
    let current = "";
    for (const insight of model.insights) {
      if (insight.group !== current) {
        current = insight.group;
        flow.sub(current);
      }
      flow.ensure(46);
      flow.paragraph(fillAmounts(insight.title, insight.values, currency, rate), { bold: true, gap: 1 });
      flow.paragraph(fillAmounts(insight.text, insight.values, currency, rate), { gap: 1, indent: 8 });
      flow.paragraph(insight.source, { size: 8, color: MUTED, indent: 8, gap: 6 });
    }
  }

  flow.heading("Completeness status");
  flow.paragraph(`Report status: ${model.completeness.status}`, { bold: true, color: model.incomplete ? AMBER : GREEN, gap: 1 });
  flow.paragraph(`Checks passed: ${model.completeness.checks}`);
  let missingPage = flow.page;
  if (model.completeness.missing.length > 0) {
    flow.ensure(30);
    missingPage = flow.page;
    flow.sub("Missing items");
    for (const item of model.completeness.missing) {
      flow.paragraph(item.title, { bold: true, color: AMBER, gap: 1 });
      flow.paragraph(item.text, { indent: 8, gap: 6 });
    }
  }
  flow.sub("Passed");
  for (const item of model.completeness.passed) {
    flow.paragraph(item.title, { bold: true, gap: 1 });
    flow.paragraph(item.text, { indent: 8, gap: 6 });
  }

  // The furniture of every page, now that the count and the missing items' page are known
  const total = flow.pages.length;
  return flow.pages.map((ops, index): PageModel => {
    const page = new Flow(0);
    page.pages = [[]];
    const furniture = page.ops;
    const put = (x: number, y: number, s: string, size: number, bold = false, color: Rgb = INK, align: "left" | "right" = "left", width = 0) => page.text(x, y, s, size, bold, color, align, width);
    put(MARGIN, 34, "CamFinSight", 15, true, PRIMARY);
    put(MARGIN, 56, model.title, 13, true, INK);
    put(MARGIN, 74, `${model.business} · ${model.scopeLabel} · ${currency === "Both" ? "USD and KHR" : currency}`, 9, false, MUTED);
    if (model.incomplete) {
      const mark = "INCOMPLETE";
      const w = textWidth(mark, 12, true) + 16;
      furniture.push({ k: "rect", x: PAGE_WIDTH - MARGIN - w, y: 32, w, h: 24, stroke: RED, lw: 1.4 });
      put(PAGE_WIDTH - MARGIN - w + 8, 38, mark, 12, true, RED);
    }
    if (khr) {
      const lines = wrapText(fill(t.khrNote, { exchange_rate: rate.toLocaleString("en-US") }), 8, false, CONTENT_WIDTH);
      lines.forEach((line, n) => put(MARGIN, 90 + n * 11, line, 8, false, AMBER));
    }
    furniture.push({ k: "line", x1: MARGIN, y1: HEADER_HEIGHT - 4 + (khr ? KHR_LABEL_HEIGHT - 6 : 0), x2: PAGE_WIDTH - MARGIN, y2: HEADER_HEIGHT - 4 + (khr ? KHR_LABEL_HEIGHT - 6 : 0), w: 0.6, color: BORDER });
    furniture.push({ k: "line", x1: MARGIN, y1: FOOTER_TOP, x2: PAGE_WIDTH - MARGIN, y2: FOOTER_TOP, w: 0.6, color: BORDER });
    const missingText =
      model.missing === null ? " · Completeness details unavailable" : model.missing > 0 ? ` · ${model.missing} missing ${model.missing === 1 ? "item" : "items"} listed on page ${missingPage}` : " · Complete";
    put(MARGIN, FOOTER_TOP + 8, `Generated ${model.generated}${missingText}`, 8, false, MUTED);
    put(MARGIN, FOOTER_TOP + 8, `${index + 1} / ${total}`, 8, false, MUTED, "right", CONTENT_WIDTH);
    return { ops: [...furniture, ...ops] };
  });
}
