import { formatMoney, NO_FIGURE } from "@/lib/money";
import type { ShopifyOrderLine, ShopifyOrderRecord } from "@/lib/types/integrations";
import { fill, lineList, lineSuffixes, orderNumber, problems } from "./content";

export const LINES_SHOWN = 5;

export function lineName(line: Pick<ShopifyOrderLine, "title" | "sku" | "gift_card">): string {
  if (line.gift_card) return `${line.title}${lineSuffixes.giftCard}`;
  const sku = line.sku?.trim();
  return sku ? sku : `${line.title}${lineSuffixes.noSku}`;
}

/** Names joined with ", ": all of them when there are 5 or fewer, otherwise the first 5 and the count of the rest */
function namesText(names: string[]): string {
  if (names.length <= LINES_SHOWN) return names.join(", ");
  return fill(lineList.more, { lines: names.slice(0, LINES_SHOWN).join(", "), count: names.length - LINES_SHOWN });
}

export const unmatchedLines = (record: Pick<ShopifyOrderRecord, "lines">): ShopifyOrderLine[] => (record.lines ?? []).filter((line) => line.unmatched);

export function lineListText(record: Pick<ShopifyOrderRecord, "lines" | "problem_detail">): string {
  const marked = unmatchedLines(record);
  if (marked.length > 0) return namesText(marked.map(lineName));
  return namesText((record.problem_detail ?? "").split(", ").filter((name) => name !== ""));
}

/** A total in the store's currency: USD and KHR through the shared formatter, any other as its code and the number */
export function formatRecordTotal(total_amount: number, currency: string): string {
  if (currency === "USD" || currency === "KHR") return formatMoney(total_amount, currency);
  return `${currency} ${formatMoney(total_amount, "USD", { symbol: false })}`;
}

/** The Order column: `#1048`, or "—" for a refund whose order isn't stored */
export const orderText = (record: Pick<ShopifyOrderRecord, "order_number">): string =>
  record.order_number ? fill(orderNumber, { order_number: record.order_number }) : NO_FIGURE;

/** The Problem column, from the record's `problem_code` and `problem_detail` */
export function problemText(record: Pick<ShopifyOrderRecord, "problem_code" | "problem_detail" | "lines" | "total_amount" | "currency">): string {
  const detail = record.problem_detail ?? "";
  switch (record.problem_code) {
    case "UNMATCHED_SKU":
      return fill(problems.UNMATCHED_SKU, { line_list: lineListText(record) });
    case "UNSUPPORTED_CURRENCY":
      return fill(problems.UNSUPPORTED_CURRENCY, { currency: record.currency });
    case "SALE_FAILED":
      return fill(problems.SALE_FAILED, { problem_detail: detail });
    case "PARTIAL_REFUND":
      return fill(problems.PARTIAL_REFUND, { amount: formatRecordTotal(record.total_amount, record.currency) });
    case "ORDER_NOT_FOUND":
      return problems.ORDER_NOT_FOUND;
    case "TOTAL_MISMATCH": {
      const [shopify_total = "", sale_total = ""] = detail.split(" vs ");
      return fill(problems.TOTAL_MISMATCH, { shopify_total, sale_total });
    }
    default:
      return "";
  }
}
