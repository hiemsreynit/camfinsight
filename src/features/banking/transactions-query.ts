import type { TransactionQuery } from "./banking-service";
import type { transactionsView } from "./queries";
import { lastDayOf } from "./rules";

export const UNCATEGORISED = "uncategorised";

/** The Transactions tab's view as the endpoint's query: a month is its first and last day, "all" has no bounds, and nothing asked is the default month */
export function queryOf(view: ReturnType<typeof transactionsView>): TransactionQuery {
  const uncategorised = view.category === UNCATEGORISED;
  const query: TransactionQuery = { search: view.q, direction: view.type, transaction_category_id: uncategorised ? null : view.category, uncategorised, reconciliation_status: view.reconciliation, page: view.page, size: view.size };
  if (view.date === null) {
    query.date_from = null;
    query.date_to = null;
  } else if (view.date !== undefined) {
    query.date_from = view.date;
    query.date_to = lastDayOf(view.date);
  }
  return query;
}
