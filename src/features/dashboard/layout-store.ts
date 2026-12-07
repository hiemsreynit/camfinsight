export const KPI_IDS = ["revenue", "expenses", "net_profit", "health"] as const;
export const ACCOUNT_IDS = ["receivable", "payable"] as const;
/** The other cards of the board: the chart, Needs attention and Recent transactions */
export const PANEL_IDS = ["chart", "attention", "transactions"] as const;
export const CARD_IDS = ["revenue", "expenses", "net_profit", "health", "chart", "attention", "receivable", "payable", "transactions"] as const;

export type KpiId = (typeof KPI_IDS)[number];
export type AccountId = (typeof ACCOUNT_IDS)[number];
export type PanelId = (typeof PANEL_IDS)[number];
export type CardId = (typeof CARD_IDS)[number];
/** Every card is in one group and moves among all the others */
export type Group = "board";
/** Every card in order (hidden ones keep their place, so showing one puts it back where it was), and the hidden ones */
export type Layout = { cards: CardId[]; hidden: CardId[] };

/** The card ids in the default order: the KPI cards, the chart with Needs attention, the two accounts, then Recent transactions */
export const DEFAULT_LAYOUT: Layout = { cards: [...CARD_IDS], hidden: [] };

export const layoutKey = (user_id: string): string => `dashboard_layout:${user_id}`;

const isPermutation = <T extends string>(value: unknown, ids: readonly T[]): value is T[] =>
  Array.isArray(value) && value.length === ids.length && ids.every((id) => value.includes(id)) && new Set(value).size === ids.length;

export function parseLayout(raw: string): Layout | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  return toLayout(value);
}

/**
 * A layout from the account or from this browser, checked against the board's own cards. Anything else (a card
 * that no longer exists, one missing, a repeat) is `null`, and the default shows.
 */
export function toLayout(value: unknown): Layout | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const { cards, hidden, kpi, accounts } = value as Record<string, unknown>;
  // A layout saved before cards could be hidden has no `hidden`: every card shows
  const hiddenCards = hidden === undefined ? [] : isSubset(hidden, CARD_IDS) ? [...hidden] : null;
  if (hiddenCards === null) return null;
  if (cards !== undefined) return isPermutation(cards, CARD_IDS) ? { cards: [...cards], hidden: hiddenCards } : null;
  if (isPermutation(kpi, KPI_IDS) && isPermutation(accounts, ACCOUNT_IDS)) return { cards: [...kpi, "chart", "attention", ...accounts, "transactions"], hidden: hiddenCards };
  return null;
}

const isSubset = <T extends string>(value: unknown, ids: readonly T[]): value is T[] =>
  Array.isArray(value) && value.every((id) => ids.includes(id)) && new Set(value).size === value.length;

/** The layout saved to the user's account, as the dashboard loads it with its figures */
export type AccountLayout =
  | { state: "saved"; layout: unknown }
  | { state: "none" }
  /** The account couldn't be read (offline, or an identity-service without the endpoint): this browser's copy is used */
  | { state: "unavailable" };

/** The layout the board opens with: the account's, or this browser's copy when the account can't be read */
export function initialLayout(user_id: string, account: AccountLayout): Layout {
  if (account.state === "saved") return toLayout(account.layout) ?? fresh();
  if (account.state === "none") return fresh();
  return readLayout(user_id).layout;
}

export type LayoutRead =
  /** A valid saved order */
  | { state: "ok"; layout: Layout }
  /** Nothing saved */
  | { state: "missing"; layout: Layout }
  /** Something saved that isn't valid: the default shows, and nothing overwrites it until the next save */
  | { state: "invalid"; layout: Layout }
  | { state: "unavailable"; layout: Layout };

const fresh = (): Layout => ({ cards: [...DEFAULT_LAYOUT.cards], hidden: [] });

export function readLayout(user_id: string): LayoutRead {
  let raw: string | null;
  try {
    raw = localStorage.getItem(layoutKey(user_id));
  } catch {
    return { state: "unavailable", layout: fresh() };
  }
  if (raw === null) return { state: "missing", layout: fresh() };
  const layout = parseLayout(raw);
  return layout ? { state: "ok", layout } : { state: "invalid", layout: fresh() };
}

export function saveLayout(user_id: string, layout: Layout): boolean {
  try {
    localStorage.setItem(layoutKey(user_id), JSON.stringify({ cards: layout.cards, hidden: layout.hidden }));
    return true;
  } catch {
    return false;
  }
}

export function clearLayout(user_id: string): void {
  try {
    localStorage.removeItem(layoutKey(user_id));
  } catch {
    // Storage blocked: nothing saved, nothing to remove
  }
}

/** The list with the card at `from` moved to `to`: what a drop does. Out-of-range indexes leave it as it was. */
export function moveCard<T>(order: readonly T[], from: number, to: number): T[] {
  const next = [...order];
  if (from === to || from < 0 || to < 0 || from >= next.length || to >= next.length) return next;
  const [card] = next.splice(from, 1);
  next.splice(to, 0, card);
  return next;
}

export function isDefaultLayout(layout: Layout): boolean {
  return layout.hidden.length === 0 && layout.cards.every((id, index) => id === DEFAULT_LAYOUT.cards[index]);
}

/** The cards on the board, in order */
export const visibleCards = (layout: Layout): CardId[] => layout.cards.filter((id) => !layout.hidden.includes(id));

/** A card's width on the 12-column board (large screens). It never changes: hiding or moving cards leaves the others as they are. */
export const CARD_SPAN: Record<CardId, number> = {
  revenue: 3,
  expenses: 3,
  net_profit: 3,
  health: 3,
  chart: 8,
  attention: 4,
  receivable: 6,
  payable: 6,
  transactions: 12,
};

/** Cards of one kind are the same height, so a row holds one kind only: a short card beside a tall one would stretch to its height */
const KIND: Record<CardId, string> = {
  revenue: "kpi",
  expenses: "kpi",
  net_profit: "kpi",
  health: "kpi",
  chart: "panel",
  attention: "panel",
  receivable: "account",
  payable: "account",
  transactions: "transactions",
};

/** The visible cards grouped into the board's rows: in order, up to 12 columns, one kind per row */
export function boardRows(visible: readonly CardId[]): CardId[][] {
  const rows: CardId[][] = [];
  for (const id of visible) {
    const row = rows.at(-1);
    const used = row?.reduce((sum, card) => sum + CARD_SPAN[card], 0) ?? 12;
    if (row && used + CARD_SPAN[id] <= 12 && KIND[row[0]] === KIND[id]) row.push(id);
    else rows.push([id]);
  }
  return rows;
}

/**
 * The first card of each row. The grid must start these on a new line: a row that leaves columns free (one KPI
 * tile is 3 of 12) would otherwise pull the next row's card up beside it, where the shorter card stretches.
 */
export const boardRowStarts = (visible: readonly CardId[]): Set<CardId> => new Set(boardRows(visible).map((row) => row[0]));

export const hideCard = (layout: Layout, id: CardId): Layout =>
  layout.hidden.includes(id) ? layout : { cards: layout.cards, hidden: [...layout.hidden, id] };

/** Back where it was in the order */
export const showCard = (layout: Layout, id: CardId): Layout => ({ cards: layout.cards, hidden: layout.hidden.filter((h) => h !== id) });

export const showAllCards = (layout: Layout): Layout => ({ cards: layout.cards, hidden: [] });

/**
 * A drop on the board: `from` and `to` are positions among the visible cards. The visible cards move; the
 * hidden ones keep their slots in the full order.
 */
export function moveVisibleCard(layout: Layout, from: number, to: number): Layout {
  const moved = moveCard(visibleCards(layout), from, to);
  let next = 0;
  return { cards: layout.cards.map((id) => (layout.hidden.includes(id) ? id : moved[next++])), hidden: layout.hidden };
}
