"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BellOffIcon, SearchXIcon } from "lucide-react";
import { useViewer } from "@/components/layout/use-viewer";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterMenu } from "@/components/shared/filter-menu";
import { Fresh } from "@/components/shared/fresh";
import { PendingButton } from "@/components/shared/pending-button";
import { notify } from "@/components/shared/toaster";
import { ScreenLoad } from "@/components/shared/screen-load";
import { Button, buttonVariants } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDay } from "@/lib/format";
import { useFocusOnArrival } from "@/lib/use-focus";
import { usePending } from "@/lib/use-pending";
import { useView } from "@/lib/use-view";
import { cn } from "@/lib/utils";
import type { Notification } from "@/lib/types/notifications";
import { alertNames, answers, emptyStates, fill, page, toasts } from "./content";
import { DeliveryLine } from "./delivery-card";
import { ListSkeleton } from "./list-skeleton";
import { branchNameOf, PageRow } from "./notification-row";
import { READ_ALL } from "./notification-rows";
import { useNotificationRows } from "./notification-rows-provider";
import { listNotificationsAction } from "./actions";
import {
  allRows,
  branchOptions,
  emptyKind,
  groupByCalendarDay,
  hasFilter,
  PAGE_SIZE,
  parseView,
  queryNotifications,
  TABS,
  typesFor,
  viewKey,
  visibleRows,
  withOverlay,
  type CalendarDay,
  type NotificationView,
  type Tab,
} from "./queries";
import { capCount } from "./rules";
import { useNotificationsLoad } from "./use-notifications-load";
import { useStickyList } from "./use-sticky-list";

export function NotificationsScreen() {
  return (
    <Fresh>
      <Screen />
    </Fresh>
  );
}

const TAB_LABELS: Record<Tab, string> = { all: page.tabAll, unread: page.tabUnread, financial: page.tabFinancial, system: page.tabSystem };

function Screen() {
  const root = useFocusOnArrival();
  const view = useView();
  const viewer = useViewer(null);
  const load = useNotificationsLoad();
  const failLoad = load.fail;
  const { rows, update, overlay, isWaiting, run, unreadCount } = useNotificationRows();

  const current = parseView(view.params, viewer.user, viewer.branches);
  const store = allRows(rows);
  const display = visibleRows(withOverlay(store, overlay), viewer.user);
  const state = viewer.ready ? load.state : "loading";
  // A tab chosen by the URL, or reached by the keyboard, is brought into view inside the scrolling tabs
  const tabsScroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    tabsScroll.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [current.tab, state]);

  // The tab and type the page last received its notifications for: the list is built only from data that belongs to the view on screen
  const fetchKey = `${current.tab}|${current.alert_type ?? ""}`;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const settled = loadedKey === fetchKey;

  useEffect(() => {
    let active = true;
    const key = `${current.tab}|${current.alert_type ?? ""}`;
    if (viewer.user) {
      void listNotificationsAction({
        feed: current.tab === "financial" ? "FINANCIAL" : current.tab === "system" ? "SYSTEM" : undefined,
        is_read: current.tab === "unread" ? false : undefined,
        alert_type: current.alert_type ? current.alert_type : undefined,
      }).then((res) => {
        if (!active) return;
        if (res.ok) {
          update((prev) => ({ ...prev, notifications: res.data.notifications }));
          setLoadedKey(key);
        } else {
          failLoad();
        }
      }).catch(() => {
        if (active) failLoad();
      });
    }
    return () => {
      active = false;
    };
  }, [viewer.user, current.tab, current.alert_type, update, failLoad]);
  const listKey = `${viewer.user?.user_id}|${viewKey(current)}`;
  const tabCounts: Record<Tab, number | null> = { all: null, unread: unreadCount, financial: null, system: null };

  function markAllRead() {
    run({
      key: READ_ALL,
      ids: queryNotifications(display, current).filter((row) => !row.is_read).map((row) => row.notification_id),
      is_read: true,
      fails: load.fails,
      failure_text: toasts.manyFailed,
    });
  }

  return (
    <div ref={root} className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 id="notifications-heading" tabIndex={-1} className="text-2xl font-semibold outline-none">
            {page.title}
          </h1>
          {viewer.ready ? (
            <p className="mt-1 text-sm text-muted-foreground">
              {viewer.scope.locked ? fill(page.managerText, { branch_name: viewer.ownBranch?.branch_name ?? "" }) : page.ownerText}
            </p>
          ) : null}
          <DeliveryLine connected={viewer.user === null ? null : !!viewer.user.telegram_chat_id} />
        </div>
        <div className="flex shrink-0 gap-2">
          <PendingButton
            type="button"
            compact
            variant="outline"
            pending={isWaiting(READ_ALL)}
            disabled={state !== "ready"}
            onClick={markAllRead}
          >
            {page.markAllRead}
          </PendingButton>
          <Link href="/notifications/preferences" className={cn(buttonVariants({ variant: "outline" }), "h-10 px-4")}>
            {page.preferences}
          </Link>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        {viewer.scope.locked ? (
          <p data-slot="manager-note" className="rounded-lg border bg-muted/50 px-4 py-3 text-sm">
            {fill(page.managerNote, { branch_name: viewer.ownBranch?.branch_name ?? "" })}
          </p>
        ) : null}
        <ScreenLoad state={state} skeleton={<ListSkeleton />} errorText={answers.loadFailed} retryLabel={answers.tryAgain} onRetry={load.retry}>
          <Tabs value={current.tab} onValueChange={(next) => {
              const tab = TABS.find((value) => value === next) ?? "all";
              const keepType = current.alert_type !== null && typesFor(tab, viewer.user).includes(current.alert_type);
              view.set({ tab: tab === "all" ? null : tab, ...(keepType ? {} : { alert_type: null }) });
            }}>
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b">
              <div ref={tabsScroll} data-slot="tabs-scroll" className="-mx-1 min-w-0 overflow-x-auto px-1 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <TabsList variant="line" aria-labelledby="notifications-heading" className="h-[calc(2.5rem+7px)]! w-full items-start justify-start gap-2">
                  {TABS.map((value) => (
                    <TabsTrigger key={value} value={value} className="h-10! flex-none gap-2 px-3 data-active:text-accent-foreground">
                      {TAB_LABELS[value]}
                      {tabCounts[value] === null ? null : (
                        <span className={cn("font-numeric text-xs font-semibold tabular-nums", tabCounts[value] === 0 ? "text-muted-foreground" : "text-primary")}>{capCount(tabCounts[value])}</span>
                      )}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </div>
              <div className="pb-2">
                <FilterBar view={current} user={viewer.user} branches={viewer.branches} showBranch={!viewer.scope.locked} onChange={(changes) => view.set(changes)} />
              </div>
            </div>
            <TabsContent value={current.tab} className="flex flex-col gap-4 pt-2">
              {settled ? (
                <NotificationList
                  key={listKey}
                  listKey={listKey}
                  view={current}
                  display={display}
                  branches={viewer.branches}
                  fails={load.fails}
                  onViewAll={() => view.set({ tab: null })}
                  onClear={() => view.set({ alert_type: null, branch: null })}
                />
              ) : (
                <ListSkeleton bare />
              )}
            </TabsContent>
          </Tabs>
        </ScreenLoad>
      </div>
    </div>
  );
}

function FilterBar({
  view,
  user,
  branches,
  showBranch,
  onChange,
}: {
  view: NotificationView;
  user: ReturnType<typeof useViewer>["user"];
  branches: ReturnType<typeof useViewer>["branches"];
  showBranch: boolean;
  onChange: (changes: Record<string, string | null>) => void;
}) {
  const typeOptions = [{ value: "", label: page.tabAll }, ...typesFor(view.tab, user).map((type) => ({ value: type, label: alertNames[type] }))];
  const branchChoices = branchOptions(branches);
  const branchChoice = branchChoices.find((branch) => branch.branch_id === view.branch);
  return (
    <div data-slot="filters" className="flex flex-wrap items-center gap-3">
      <FilterMenu
        triggerLabel={view.alert_type === null ? page.typeAll : fill(page.typeFilter, { type: alertNames[view.alert_type] })}
        value={view.alert_type ?? ""}
        options={typeOptions}
        onChange={(next) => onChange({ alert_type: next === "" ? null : next })}
      />
      {showBranch ? (
        <FilterMenu
          triggerLabel={branchChoice ? fill(page.branchFilter, { branch_name: branchChoice.branch_name }) : page.branchAll}
          value={view.branch ?? ""}
          options={[{ value: "", label: page.allBranches }, ...branchChoices.map((branch) => ({ value: branch.branch_id, label: branch.branch_name }))]}
          onChange={(next) => onChange({ branch: next === "" ? null : next })}
        />
      ) : null}
    </div>
  );
}

const GROUP_LABELS = { today: page.groupToday, yesterday: page.groupYesterday, earlier: page.groupEarlier } as const;

function NotificationList({
  listKey,
  view,
  display,
  branches,
  fails,
  onViewAll,
  onClear,
}: {
  listKey: string;
  view: NotificationView;
  display: Notification[];
  branches: ReturnType<typeof useViewer>["branches"];
  fails: boolean;
  onViewAll: () => void;
  onClear: () => void;
}) {
  const ids = useStickyList(listKey, () => queryNotifications(display, view).map((row) => row.notification_id));
  const [limit, setLimit] = useState(PAGE_SIZE);
  const { pending, run } = usePending(0);

  if (ids.length === 0) {
    const kind = emptyKind(display.length, view);
    if (kind === "none") return <EmptyList icon={<BellOffIcon />} title={emptyStates.none} />;
    if (kind === "unread") {
      return (
        <EmptyList icon={<BellOffIcon />} title={emptyStates.unread}>
          <Button type="button" variant="outline" className="h-10 px-4" onClick={onViewAll}>
            {page.viewAllNotifications}
          </Button>
        </EmptyList>
      );
    }
    return (
      <EmptyList icon={<SearchXIcon />} title={emptyStates.filtered}>
        {hasFilter(view) ? (
          <Button type="button" variant="outline" className="h-10 px-4" onClick={onClear}>
            {page.clearFilters}
          </Button>
        ) : null}
      </EmptyList>
    );
  }

  const byId = new Map(display.map((row) => [row.notification_id, row]));
  const listed = ids.slice(0, limit).map((id) => byId.get(id)).filter((row) => row !== undefined);
  const days: CalendarDay[] = groupByCalendarDay(listed);

  return (
    <>
      <div className="flex flex-col">
        {days.map(({ day, relative, rows }) => (
          <section key={day} data-group={relative ?? day} aria-labelledby={`day-${day}`} className="flex flex-col">
            <h2 id={`day-${day}`} className="flex items-baseline gap-3 border-b px-4 pt-5 pb-2">
              <span className="text-sm font-semibold">{relative ? GROUP_LABELS[relative] : formatDay(day)}</span>
              {relative ? <span className="font-numeric text-sm text-muted-foreground tabular-nums">{formatDay(day)}</span> : null}
            </h2>
            <ul className="divide-y divide-border/60">
              {rows.map((row) => (
                <PageRow key={row.notification_id} row={row} branchName={branchNameOf(branches, row.branch_id)} fails={fails} />
              ))}
            </ul>
          </section>
        ))}
      </div>
      {ids.length > limit ? (
        <div className="flex justify-center">
          <PendingButton type="button" compact variant="outline" pending={pending} onClick={() =>
              run(() => {
                if (fails) notify({ title: toasts.loadMoreFailed, tone: "error" });
                else setLimit((current) => current + PAGE_SIZE);
              })
            }>
            {page.loadMore}
          </PendingButton>
        </div>
      ) : null}
    </>
  );
}

function EmptyList({ icon, title, children }: { icon: React.ReactNode; title: string; children?: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-card">
      <EmptyState icon={icon} title={title}>
        {children}
      </EmptyState>
    </section>
  );
}

/** What the page shows before its client screen has loaded: the heading and a same-shape skeleton */
export function NotificationsFallback() {
  return (
    <div className="flex flex-col gap-6">
      <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
        {page.title}
      </h1>
      <ListSkeleton />
    </div>
  );
}
