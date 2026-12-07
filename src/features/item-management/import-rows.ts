/** Column matching and row checks for the item file import. Pure: no React, no server. */
import { LIMITS, MAX_MONEY, MAX_QUANTITY } from "./rules";

export const IMPORT_FIELDS = ["name", "sku", "category", "unit", "cost", "selling", "opening", "minimum", "currency"] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];
/** Field -> column index in the sheet, or -1 for "not in the file". */
export type ColumnMap = Record<ImportField, number>;

/** Header names each field is recognised by (lower case, letters and digits only), best first. */
const SYNONYMS: Record<ImportField, string[]> = {
  name: ["itemname", "name", "productname", "titleenglish", "title", "product", "item", "description", "titlekhmer"],
  sku: ["sku", "barcode", "itemcode", "productcode", "code", "upc", "ean"],
  category: ["category", "categoryname", "itemcategory", "collectionname", "collection", "group", "department", "type"],
  unit: ["unit", "unitname", "uom", "unitofmeasure"],
  cost: ["costprice", "cost", "unitcost", "purchaseprice", "buyprice", "buyingprice"],
  selling: ["sellingprice", "saleprice", "price", "retailprice", "unitprice", "originalprice"],
  opening: ["openingquantity", "openingstock", "availableqty", "available", "quantity", "qty", "stock", "onhand", "instock"],
  minimum: ["minimumstock", "minstock", "minimum", "reorderlevel", "reorderpoint", "bufferqty", "minqty"],
  currency: ["currency", "currencycode"],
};

export const DEFAULT_UNIT = "Piece";
export const DEFAULT_CATEGORY = "Uncategorised";
const NO_CATEGORY = new Set(["", "nocollection", "none", "uncategorised", "uncategorized", "na"]);

const key = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Picks the sheet with the most rows (the item list, not a summary tab). */
export function pickSheet<T extends { rows: string[][] }>(sheets: T[]): number {
  return sheets.reduce((best, sheet, i) => (sheet.rows.length > sheets[best].rows.length ? i : best), 0);
}

export function guessColumns(header: string[]): ColumnMap {
  const keys = header.map(key);
  const used = new Set<number>();
  const map = {} as ColumnMap;
  for (const field of IMPORT_FIELDS) {
    map[field] = -1;
    for (const synonym of SYNONYMS[field]) {
      const index = keys.findIndex((k, i) => k === synonym && !used.has(i));
      if (index >= 0) {
        map[field] = index;
        used.add(index);
        break;
      }
    }
  }
  return map;
}

export type RowStatus = "ready" | "suspicious" | "duplicate" | "invalid";

export type CheckedRow = {
  /** The row number in the file (the header is row 1) */
  row: number;
  name: string;
  sku: string;
  category: string;
  unit: string;
  cost: number | null;
  selling: number | null;
  opening: number;
  minimum: number | null;
  allowsDecimals: boolean;
  status: RowStatus;
  notes: string[];
};

export type Notes = {
  nameMissing: string;
  nameLong: string;
  skuLong: string;
  categoryLong: string;
  unitLong: string;
  moneyRange: string;
  quantityRange: string;
  sellingMissing: string;
  sellingBad: string;
  sellingNegative: string;
  costMissing: string;
  costBad: string;
  costNegative: string;
  openingBad: string;
  minimumBad: string;
  notUsd: string;
  duplicateExisting: string;
  duplicateFile: string;
  suspicious: string;
};

/** "1,234.50", "$3.5", "12" -> number; "" -> null; anything else -> NaN */
function number(text: string): number | null {
  const clean = text.replace(/[\s,$៛]/g, "").replace(/USD$/i, "");
  if (clean === "") return null;
  return /^-?\d+(\.\d+)?$/.test(clean) ? Number(clean) : Number.NaN;
}

const cents = (n: number) => Math.round(n * 100) / 100;

export function checkRows(rows: string[][], map: ColumnMap, existingSkus: Set<string>, notes: Notes): CheckedRow[] {
  const cell = (row: string[], field: ImportField) => (map[field] >= 0 ? (row[map[field]] ?? "").trim() : "");
  const seen = new Map<string, number>();
  return rows.map((raw, i) => {
    const row = i + 2;
    const found: string[] = [];
    let invalid = false;
    const flag = (note: string) => {
      found.push(note);
      invalid = true;
    };

    const name = cell(raw, "name").replace(/[<>]/g, "");
    if (!name) flag(notes.nameMissing);
    else if (name.length > 100) flag(notes.nameLong);

    const sku = cell(raw, "sku");
    if (sku.length > 50) flag(notes.skuLong);

    const categoryText = cell(raw, "category");
    // Compare only spacing and case: key() drops non-Latin letters, so a Khmer category would look empty
    const category = NO_CATEGORY.has(categoryText.toLowerCase().replace(/[\s_./-]/g, "")) ? DEFAULT_CATEGORY : categoryText;
    // Longer than the database keeps: flag the row rather than cut the name short (or have the save refuse it)
    if (category.length > LIMITS.categoryName) flag(notes.categoryLong);
    const unit = cell(raw, "unit") || DEFAULT_UNIT;
    if (unit.length > LIMITS.unitName) flag(notes.unitLong);

    const currency = cell(raw, "currency").toUpperCase();
    if (currency && currency !== "USD" && currency !== "$") flag(notes.notUsd);

    const selling = number(cell(raw, "selling"));
    if (selling === null) flag(notes.sellingMissing);
    else if (Number.isNaN(selling)) flag(notes.sellingBad);
    else if (selling < 0) flag(notes.sellingNegative);

    const costRaw = number(cell(raw, "cost"));
    let suspicious = false;
    if (costRaw === null) {
      found.push(notes.costMissing);
      suspicious = true;
    } else if (Number.isNaN(costRaw)) flag(notes.costBad);
    else if (costRaw < 0) flag(notes.costNegative);
    const cost = costRaw === null ? 0 : costRaw;

    // Prices are numeric(15,2) and quantities numeric(12,3): more decimals or digits than that would be rounded or refused
    const tooPrecise = (value: number | null, decimals: number, max: number) => value !== null && !Number.isNaN(value) && (value > max || Math.round(value * 10 ** decimals) / 10 ** decimals !== value);
    if (tooPrecise(selling, 2, MAX_MONEY) || tooPrecise(costRaw, 2, MAX_MONEY)) flag(notes.moneyRange);

    const openingRaw = number(cell(raw, "opening"));
    if (openingRaw !== null && (Number.isNaN(openingRaw) || openingRaw < 0)) flag(notes.openingBad);
    const opening = openingRaw !== null && !Number.isNaN(openingRaw) && openingRaw > 0 ? openingRaw : 0;

    const minimumRaw = number(cell(raw, "minimum"));
    if (minimumRaw !== null && (Number.isNaN(minimumRaw) || minimumRaw < 0)) flag(notes.minimumBad);
    if (tooPrecise(openingRaw, 3, MAX_QUANTITY) || tooPrecise(minimumRaw, 3, MAX_QUANTITY)) flag(notes.quantityRange);
    const minimum = minimumRaw !== null && !Number.isNaN(minimumRaw) && minimumRaw > 0 ? minimumRaw : null;

    let status: RowStatus = invalid ? "invalid" : "ready";
    if (!invalid && sku) {
      const k = sku.toLowerCase();
      if (existingSkus.has(k)) {
        found.push(notes.duplicateExisting);
        status = "duplicate";
      } else if (seen.has(k)) {
        found.push(notes.duplicateFile.replace("{row}", String(seen.get(k))));
        status = "duplicate";
      } else seen.set(k, row);
    }
    if (status === "ready" && selling !== null && !Number.isNaN(selling) && cost > selling) {
      found.push(notes.suspicious);
      suspicious = true;
    }
    if (status === "ready" && suspicious) status = "suspicious";

    return {
      row,
      name,
      sku,
      category,
      unit,
      cost: Number.isNaN(cost) ? null : cents(cost),
      selling: selling === null || Number.isNaN(selling) ? null : cents(selling),
      opening,
      minimum,
      allowsDecimals: !Number.isInteger(opening) || (minimum !== null && !Number.isInteger(minimum)),
      status,
      notes: found,
    };
  });
}

/** Rows that can be sent: ready and suspicious ones (duplicates and invalid rows never are). */
export const importable = (row: CheckedRow) => row.status === "ready" || row.status === "suspicious";

export function templateCsv(header: string[], example: string[]): string {
  const quote = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return `﻿${header.map(quote).join(",")}\n${example.map(quote).join(",")}\n`;
}
