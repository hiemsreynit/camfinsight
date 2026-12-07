import { categoryFor } from "@/lib/finance-figures";
import type { FinanceRows } from "@/lib/finance-rows";
import type { StatementLine } from "@/lib/types/reconciliations";
import { ruleTextFrom } from "./rules";

export type LineSuggestion = {
  category_id: string | null;
  /** Percent; null when the AI has no suggestion */
  confidence: number | null;
  rule_id: string | null;
  text: string;
  /** Earlier records with that category and those words */
  earlier: number;
};

const LOW = 80;

export function suggestionFor(rows: FinanceRows, line: Pick<StatementLine, "description" | "category_id">): LineSuggestion {
  const text = ruleTextFrom(line.description);
  const rule = categoryFor(line.description, rows.rules, rows.categories);
  const picked = line.category_id && line.category_id !== rule?.category_id ? line.category_id : null;
  const category_id = picked ?? line.category_id ?? rule?.category_id ?? null;
  const earlier = category_id ? rows.transactions.filter((t) => t.category_id === category_id && text !== "" && (t.description ?? "").toLowerCase().includes(text.toLowerCase())).length : 0;
  return { category_id, confidence: picked ? null : rule ? 95 : null, rule_id: picked ? null : (rule?.rule_id ?? null), text, earlier };
}

export const isLowConfidence = (rows: FinanceRows, line: Pick<StatementLine, "description" | "category_id">) => {
  const suggestion = suggestionFor(rows, line);
  return suggestion.confidence === null || suggestion.confidence < LOW;
};
