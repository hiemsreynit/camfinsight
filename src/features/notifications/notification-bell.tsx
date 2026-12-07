"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { BellIcon } from "lucide-react";
import { useViewer, type Viewer } from "@/components/layout/use-viewer";
import { EmptyState } from "@/components/shared/empty-state";
import { Button, buttonVariants } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { bell, toasts } from "./content";
import { branchNameOf, OpenControl } from "./notification-row";
import { READ_ALL } from "./notification-rows";
import { useNotificationRows } from "./notification-rows-provider";
import { allRows, latestForBell, visibleRows, withOverlay } from "./queries";
import { capCount } from "./rules";
import { useNotificationsLoad } from "./use-notifications-load";

export function NotificationBell() {
  return (
    <Suspense fallback={<Skeleton className="size-10 rounded-lg" />}>
      <Bell />
    </Suspense>
  );
}

function Bell() {
  const viewer = useViewer(null);
  const load = useNotificationsLoad();
  const { unreadCount } = useNotificationRows();
  const [open, setOpen] = useState(false);

  if (!viewer.ready) return <Skeleton className="size-10 rounded-lg" />;

  const figure = load.state === "ready" && unreadCount !== null && unreadCount > 0 ? capCount(unreadCount) : null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button variant="ghost" size="icon" className="relative size-10 text-muted-foreground" />}>
        <BellIcon aria-hidden="true" className="size-5" />
        <span className="sr-only">{bell.label}</span>
        {figure === null ? null : (
          <>
            <span className="sr-only"> </span>
            <span
              data-slot="bell-badge"
              className="absolute -top-0.5 -right-0.5 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-primary px-1 font-numeric text-[0.6875rem] leading-none font-semibold text-primary-foreground tabular-nums ring-2 ring-card"
            >
              {figure}
            </span>
          </>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-2rem))] gap-0 p-0">
        <BellPanel viewer={viewer} load={load} close={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}

function BellPanel({
  viewer,
  load,
  close,
}: {
  viewer: Viewer;
  load: ReturnType<typeof useNotificationsLoad>;
  close: () => void;
}) {
  const { rows, overlay, isWaiting, run } = useNotificationRows();
  // What the rows read: a row in flight already shows its new state
  const visible = visibleRows(withOverlay(allRows(rows), overlay), viewer.user);
  const [held] = useState(() => latestForBell(visible).map((row) => row.notification_id));
  const shown = held.map((id) => visible.find((row) => row.notification_id === id)).filter((row) => row !== undefined);
  const waiting = isWaiting(READ_ALL);

  function markAllRead() {
    run({
      key: READ_ALL,
      ids: visible.filter((row) => !row.is_read).map((row) => row.notification_id),
      is_read: true,
      fails: load.fails,
      failure_text: toasts.manyFailed,
    });
  }

  return (
    <>
      <div className="flex items-center justify-between gap-2 border-b py-1.5 pr-1.5 pl-4">
        <PopoverTitle className="text-base font-semibold">{bell.label}</PopoverTitle>
        {load.state === "ready" && visible.length > 0 ? (
          <Button type="button" variant="ghost" className="h-10 px-3 text-accent-foreground" disabled={waiting} onClick={markAllRead}>
            {bell.markAllRead}
          </Button>
        ) : null}
      </div>

      {load.state === "loading" || !viewer.ready ? (
        <ul aria-busy="true" className="flex flex-col gap-3 p-4">
          {Array.from({ length: 4 }, (_, i) => (
            <li key={i} aria-hidden="true" className="flex gap-3">
              <Skeleton className="size-9 shrink-0 rounded-lg" />
              <div className="flex flex-1 flex-col gap-1.5">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-4 w-full" />
              </div>
            </li>
          ))}
        </ul>
      ) : load.state === "error" ? (
        <EmptyState className="py-8" title={bell.loadFailed}>
          <Button type="button" variant="outline" className="h-10 px-4" onClick={load.retry}>
            {bell.tryAgain}
          </Button>
        </EmptyState>
      ) : shown.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">{bell.empty}</p>
      ) : (
        <ul className="max-h-[min(28rem,60vh)] divide-y divide-border/60 overflow-y-auto">
          {shown.map((row) => (
            <li key={row.notification_id} data-bell-row={row.notification_id} data-read={row.is_read} className="flex">
              <OpenControl row={row} branchName={branchNameOf(viewer.branches, row.branch_id)} fails={load.fails} onOpen={close} />
            </li>
          ))}
        </ul>
      )}

      {load.state === "error" ? null : (
        <div className="border-t p-1.5">
          <Link href="/notifications" onClick={close} className={cn(buttonVariants({ variant: "ghost" }), "h-10 w-full justify-center text-accent-foreground")}>
            {bell.viewAll}
          </Link>
        </div>
      )}
    </>
  );
}
