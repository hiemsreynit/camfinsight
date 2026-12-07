import "server-only";

import {
  suggestCategories,
  type CategorizedExampleInput,
  type CategoryResponse,
  type CategorySuggestionItem,
  type RuleResponse,
} from "@/lib/api/banking";
import type { StatementLine } from "@/lib/types/banking";

/**
 * Category suggestions for imported statement lines (spec 2.4: "AI suggests a category for
 * each line and the importer confirms or edits it").
 *
 * finance-service only categorizes a line when it is posted, so during review a line had a
 * suggestion only from a saved rule or a matched transaction. The rest are asked of ai-service
 * here: saved rules, then descriptions categorized before, then the LLM (Qwen3-8B; Khmer text
 * on its fallback). Nothing is saved: the importer still confirms or changes each one.
 *
 * Each line is asked once: the answers are kept in this server's memory, so opening Banking
 * again doesn't call the LLM again. A slow answer never holds the page: past WAIT_MS the
 * lines show without a suggestion and are asked again on the next load.
 */

const WAIT_MS = 12_000;
const MAX_LINES = 150; // per load: the rest are asked on the next one
const MAX_HISTORY = 300; // descriptions categorized before, for the "same description" step
const KEEP_MS = 6 * 60 * 60 * 1000;
const KEEP_NOTHING_MS = 30 * 60 * 1000; // "nothing fits" is asked again sooner (new rules, categories)

// How sure each kind of answer is, on the 0-100 scale of the review screen (HIGH_CONFIDENCE is 80)
const CONFIDENCE: Record<NonNullable<CategorySuggestionItem["category_source"]>, number> = {
  RULE: 100,
  SAME_DESCRIPTION: 90,
  AI_SUGGESTION: 70,
};

type Remembered = { answer: CategorySuggestionItem | null; at: number };
const remembered = new Map<string, Remembered>();

function recall(lineId: string): Remembered | undefined {
  const kept = remembered.get(lineId);
  if (!kept) return undefined;
  const life = kept.answer?.business_category_id ? KEEP_MS : KEEP_NOTHING_MS;
  if (Date.now() - kept.at > life) {
    remembered.delete(lineId);
    return undefined;
  }
  return kept;
}

const needsSuggestion = (line: StatementLine, reviewing: Set<string>) =>
  reviewing.has(line.statement_import_id) &&
  line.suggested_category_id === null &&
  line.transaction_category_id === null &&
  !line.is_duplicate &&
  line.match_status === "UNMATCHED" &&
  line.description.trim() !== "";

export async function withAiCategorySuggestions<L extends StatementLine>(input: {
  lines: L[];
  /** Imports still being reviewed: posted ones need no suggestion */
  reviewing: Set<string>;
  categories: CategoryResponse[];
  rules: RuleResponse[];
  /** Earlier categorized transactions (description and category), newest first */
  history: CategorizedExampleInput[];
}): Promise<L[]> {
  const usable = input.categories.filter((c) => c.is_active !== false && (c.category_type === "INCOME" || c.category_type === "EXPENSE"));
  const wanted = input.lines.filter((line) => needsSuggestion(line, input.reviewing));
  if (wanted.length === 0 || usable.length === 0) return input.lines;

  const ask = wanted.filter((line) => recall(line.statement_line_id) === undefined).slice(0, MAX_LINES);
  if (ask.length > 0) {
    const request = suggestCategories({
      items: ask.map((line) => ({
        item_id: line.statement_line_id,
        record_type: "TRANSACTION",
        transaction_type: line.amount > 0 ? "INCOME" : "EXPENSE",
        description: line.description.slice(0, 500),
        original_amount: Math.abs(line.amount),
      })),
      categories: usable.map((c) => ({ business_category_id: c.business_category_id, category_name: c.category_name, category_type: c.category_type, is_active: true })),
      rules: input.rules.map((r) => ({
        business_category_rule_id: r.business_category_rule_id,
        business_category_id: r.business_category_id,
        match_type: r.match_type,
        match_text: r.match_text,
        is_active: r.is_active !== false,
      })),
      history: input.history.slice(0, MAX_HISTORY),
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), WAIT_MS);
    });
    try {
      const answer = await Promise.race([request, late]);
      if (answer) {
        const byLine = new Map(answer.suggestions.map((s) => [s.item_id, s]));
        const now = Date.now();
        for (const line of ask) remembered.set(line.statement_line_id, { answer: byLine.get(line.statement_line_id) ?? null, at: now });
      }
    } catch {
      // ai-service down or refused: the lines show without a suggestion, as before
    } finally {
      clearTimeout(timer);
    }
  }

  const known = new Set(usable.map((c) => c.business_category_id));
  return input.lines.map((line) => {
    if (!needsSuggestion(line, input.reviewing)) return line;
    const answer = recall(line.statement_line_id)?.answer;
    const category = answer?.business_category_id;
    if (!answer || !category || !known.has(category) || !answer.category_source) return line;
    return {
      ...line,
      suggested_category_id: category,
      suggestion_confidence: CONFIDENCE[answer.category_source],
      applied_rule_id: answer.category_source === "RULE" ? (answer.business_category_rule_id ?? null) : line.applied_rule_id,
      review_status: "TO_CONFIRM",
    };
  });
}
