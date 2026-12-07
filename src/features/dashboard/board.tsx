"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { DragDropProvider, KeyboardSensor, PointerSensor, useDragDropManager, type DragEndEvent, type DragOverEvent } from "@dnd-kit/react";
import { isSortable } from "@dnd-kit/react/sortable";
import { ChevronDownIcon, EyeIcon, RotateCcwIcon } from "lucide-react";
import { notify } from "@/components/shared/toaster";
import { WarningNotice } from "@/components/shared/warning-notice";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ACCOUNT_LABELS, AccountsCard } from "./accounts-card";
import { resetDashboardLayoutAction, saveDashboardLayoutAction } from "./actions";
import { ChartCard } from "./chart-card";
import { attention, chart as chartText, fill, header as headerText, layout as t, transactions as transactionsText } from "./content";
import { DashboardHeader, MonthPicker } from "./dashboard-header";
import type { DashboardFigures } from "./figures";
import { KPI_LABELS, KpiTile } from "./kpi-cards";
import {
  DEFAULT_LAYOUT,
  boardRowStarts,
  clearLayout,
  hideCard,
  initialLayout,
  isDefaultLayout,
  moveVisibleCard,
  saveLayout,
  showAllCards,
  showCard,
  visibleCards,
  type AccountId,
  type AccountLayout,
  type CardId,
  type Group,
  type KpiId,
  type Layout,
} from "./layout-store";
import { NeedsAttention } from "./needs-attention";
import { SortableCard } from "./sortable-card";
import { TransactionsCard } from "./transactions-card";

type Plugins = NonNullable<React.ComponentProps<typeof DragDropProvider>["plugins"]>;

const sensors = [PointerSensor.configure({ activationConstraints: () => undefined }), KeyboardSensor];
const plugins: Plugins = (defaults) => defaults.slice(1);

/** Where the last change to the layout is: on its way to the account, there, or kept on this browser only */
type Sync = "idle" | "saving" | "saved" | "failed";

/** A change you made to the layout: a short toast says what happened (the save to the account runs quietly) */
const toastChange = (title: string) => notify({ title });
type Revisions = Record<Group, number>;
/** The cards' entrance: the last one starts at 160 ms and rises for 350 ms */
const ENTRANCE_MS = 600;

const LABELS: Record<string, string> = { ...KPI_LABELS, ...ACCOUNT_LABELS, chart: chartText.title, attention: attention.title, transactions: transactionsText.title };

// A card's width, the same whatever is hidden or moved: a column on the phone; on `sm` (2 columns) the wide
// cards take both; on `lg` its CARD_SPAN of 12. Written out so Tailwind sees them. The first card of each row
// starts a new line (on `lg` too: its col-span resets the start), so cards of different heights never share one.
const WIDTH: Record<CardId, string> = {
  revenue: "lg:col-span-3",
  expenses: "lg:col-span-3",
  net_profit: "lg:col-span-3",
  health: "lg:col-span-3",
  chart: "sm:col-span-2 lg:col-span-8",
  attention: "sm:col-span-2 lg:col-span-4",
  receivable: "lg:col-span-6",
  payable: "lg:col-span-6",
  transactions: "sm:col-span-2 lg:col-span-12",
};
const widthClass = (id: CardId, rowStart: boolean) => cn(WIDTH[id], rowStart && "sm:col-start-1 lg:col-start-1");

const focusSlot = (selector: string) =>
  requestAnimationFrame(() => document.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true }));

function CancelOnSelection({ selectionKey }: { selectionKey: string }) {
  const manager = useDragDropManager();
  const managerRef = useRef(manager);
  useEffect(() => {
    managerRef.current = manager;
  });
  useEffect(() => {
    const current = managerRef.current;
    if (!current?.dragOperation.status.dragging) return;
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
    if (current.dragOperation.status.dragging) current.actions.stop({ canceled: true });
  }, [selectionKey]);
  return null;
}

export function Board({
  user_id,
  savedLayout,
  title,
  subtitle,
  figures,
  rate,
  branchName,
  allBranches,
  onFocusHeading,
  headerAction,
  resolvedMonth,
}: {
  user_id: string;
  /** The layout saved to the user's account, loaded with the figures */
  savedLayout: AccountLayout;
  title: string;
  subtitle: string;
  figures: DashboardFigures;
  rate: number;
  /** The scope's branch name, or null in All branches */
  branchName: string | null;
  allBranches: boolean;
  onFocusHeading: () => void;
  /** The month the figures are for (or "all"), so the picker names it when the URL has none */
  resolvedMonth?: string | null;
  headerAction?: React.ReactNode;
}) {
  const instructionId = useId();
  const [order, setOrder] = useState<Layout>(() => initialLayout(user_id, savedLayout));
  const orderRef = useRef(order);
  useEffect(() => {
    orderRef.current = order;
  });
  const [sync, setSync] = useState<Sync>("idle");
  const [announcement, setAnnouncement] = useState("");
  const [revisions, setRevisions] = useState<Revisions>({ board: 0 });
  // The cards rise in once, when the board first appears (globals.css `[data-entering]`); off
  // after that, so a drag, a re-order or a re-created grid never replays it
  const [entering, setEntering] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setEntering(false), ENTRANCE_MS);
    return () => clearTimeout(timer);
  }, []);

  // Saves go to the account one after another, so the last change is the one that stays
  const queue = useRef<Promise<void>>(Promise.resolve());
  const latest = useRef(0);

  /** Sends the layout to the account (`null`: back to the default); this browser keeps a copy for when the account can't be read */
  const persist = useCallback(
    (next: Layout | null) => {
      if (next) saveLayout(user_id, next);
      else clearLayout(user_id);
      const ticket = ++latest.current;
      setSync("saving");
      queue.current = queue.current.then(async () => {
        let ok = false;
        try {
          ok = (next ? await saveDashboardLayoutAction(next) : await resetDashboardLayoutAction()).ok;
        } catch {
          ok = false;
        }
        if (ticket === latest.current) setSync(ok ? "saved" : "failed");
      });
    },
    [user_id],
  );

  /** Shows the new layout and saves it */
  const store = useCallback(
    (next: Layout) => {
      setOrder(next);
      persist(next);
    },
    [persist],
  );

  const bump = useCallback((group: Group) => setRevisions((current) => ({ ...current, [group]: current[group] + 1 })), []);

  const focusHandle = useCallback((id: string) => focusSlot(`[data-card="${id}"] [data-slot="card-handle"]`), []);

  const onDragOver = useCallback(({ operation: { source, target } }: DragOverEvent) => {
    if (!source || !isSortable(source)) return;
    const position = target && isSortable(target) && target.id !== source.id ? target.sortable.index + 1 : source.index + 1;
    setAnnouncement(fill(t.moved, { card: LABELS[String(source.id)] ?? String(source.id), n: position, total: visibleCards(orderRef.current).length }));
  }, []);

  const onDragEnd = useCallback(
    ({ operation, canceled }: DragEndEvent) => {
      const { source, target } = operation;
      if (!source || !isSortable(source)) return;
      const group = source.group as Group;
      const byKeyboard = operation.activatorEvent instanceof KeyboardEvent;
      if (canceled) {
        if (byKeyboard) focusHandle(String(source.id));
        return;
      }
      if (!target) {
        bump(group);
        if (byKeyboard) focusHandle(String(source.id));
        return;
      }
      if (source.initialIndex === source.index) {
        if (byKeyboard) focusHandle(String(source.id));
        return;
      }
      // The positions are among the visible cards; hidden ones keep their slots
      const next = moveVisibleCard(orderRef.current, source.initialIndex, source.index);
      store(next);
      setAnnouncement(fill(t.moved, { card: LABELS[String(source.id)] ?? String(source.id), n: source.index + 1, total: visibleCards(next).length }));
      if (byKeyboard) focusHandle(String(source.id));
    },
    [bump, focusHandle, store],
  );

  const hide = (id: CardId) => {
    store(hideCard(orderRef.current, id));
    toastChange(fill(t.hidden, { card: LABELS[id] }));
    // Its buttons are gone with it: focus goes to the menu that brings it back
    focusSlot('[data-slot="hidden-cards"]');
  };

  const show = (id: CardId) => {
    store(showCard(orderRef.current, id));
    toastChange(fill(t.shown, { card: LABELS[id] }));
    focusHandle(id);
  };

  const showAll = () => {
    store(showAllCards(orderRef.current));
    toastChange(t.allShown);
  };

  const restoreDefault = () => {
    setOrder({ cards: [...DEFAULT_LAYOUT.cards], hidden: [] });
    persist(null);
    toastChange(t.restored);
    onFocusHeading();
  };

  const visible = visibleCards(order);
  const hidden = order.cards.filter((id) => order.hidden.includes(id));
  const rowStarts = boardRowStarts(visible);

  const currency = figures.currency;
  const selectionKey = `${branchName ?? ""}|${currency}`;

  return (
    <DragDropProvider sensors={sensors} plugins={plugins} onDragOver={onDragOver} onDragEnd={onDragEnd}>
      <CancelOnSelection selectionKey={selectionKey} />
      <DashboardHeader title={title} subtitle={subtitle}>
        {headerAction}
        <MonthPicker resolved={resolvedMonth} />
        {hidden.length > 0 ? (
          <DropdownMenu>
            <DropdownMenuTrigger data-slot="hidden-cards" render={<Button type="button" variant="outline" className="h-10 gap-2 px-3" />}>
              <EyeIcon aria-hidden="true" className="size-4" />
              {fill(t.hiddenMenu, { n: hidden.length })}
              <ChevronDownIcon aria-hidden="true" className="size-4 text-muted-foreground" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-52">
              {hidden.map((id) => (
                <DropdownMenuItem key={id} className="h-10" onClick={() => show(id)}>
                  <EyeIcon aria-hidden="true" />
                  {fill(t.show, { card: LABELS[id] })}
                </DropdownMenuItem>
              ))}
              {hidden.length > 1 ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="h-10" onClick={showAll}>
                    {t.showAll}
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
        {isDefaultLayout(order) ? null : (
          <Button type="button" variant="outline" className="h-10 gap-2 px-3" onClick={restoreDefault}>
            <RotateCcwIcon aria-hidden="true" className="size-4" />
            {headerText.defaultLayout}
          </Button>
        )}
      </DashboardHeader>
      <p id={instructionId} className="sr-only">
        {t.instruction}
      </p>
      <div data-slot="layout-announcer" role="status" className="sr-only">
        {announcement}
      </div>
      {sync === "failed" ? (
        <div data-slot="layout-banner" data-tone="failed">
          <WarningNotice>
            <p className="text-sm">{t.failed}</p>
          </WarningNotice>
        </div>
      ) : null}
      {visible.length === 0 ? <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{t.allHidden}</p> : null}
      <div key={`board-${revisions.board}`} data-group="board" data-entering={entering || undefined} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-12">
        {visible.map((id: CardId, index) => (
          <SortableCard
            key={id}
            id={id}
            group="board"
            index={index}
            label={LABELS[id]}
            describedBy={instructionId}
            onHide={() => hide(id)}
            className={widthClass(id, rowStarts.has(id))}
          >
            {(handle) => {
              switch (id) {
                case "revenue":
                case "expenses":
                case "net_profit":
                case "health":
                  return <KpiTile id={id as KpiId} figures={figures} branchName={branchName} currency={currency} action={handle} />;
                case "chart":
                  return <ChartCard figures={figures} rate={rate} action={handle} />;
                case "attention":
                  return <NeedsAttention figures={figures} scopeName={branchName} action={handle} />;
                case "receivable":
                case "payable":
                  return <AccountsCard kind={id as AccountId} figures={figures} allBranches={allBranches} action={handle} />;
                case "transactions":
                  return <TransactionsCard figures={figures} action={handle} />;
              }
            }}
          </SortableCard>
        ))}
      </div>
    </DragDropProvider>
  );
}
