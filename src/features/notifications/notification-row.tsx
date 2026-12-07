"use client";

import Link from "next/link";
import { MoreHorizontalIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Branch } from "@/lib/types/business-and-branches";
import type { Notification } from "@/lib/types/notifications";
import { cn } from "@/lib/utils";
import { formatTime } from "@/lib/format";
import { KindIcon } from "./alert-icon";
import { alertNames, fill, page, toasts } from "./content";
import { useNotificationRows } from "./notification-rows-provider";
import { relativeTime } from "./rules";
import { useOpenRow } from "./use-open-row";

export function branchNameOf(branches: Branch[], branch_id: string | null | undefined): string {
  if (branch_id == null) return page.allBranches;
  return branches.find((branch) => branch.branch_id === branch_id)?.branch_name ?? "";
}

export function RowBody({ row, branchName, expanded = false }: { row: Notification; branchName: string; expanded?: boolean }) {
  return (
    <>
      {row.is_read ? null : (
        <>
          <span aria-hidden="true" data-slot="unread-dot" className="absolute inset-y-3 left-0 w-[3px] rounded-full bg-primary" />
          <span className="sr-only">{page.unread}</span>
        </>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className={cn("text-sm leading-snug", row.is_read ? "text-muted-foreground" : "font-medium text-foreground", expanded ? "" : "line-clamp-3")}>
          <Figures text={row.message} />
        </span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <KindIcon type={row.alert_type} className="size-3.5" />
            {alertNames[row.alert_type]}
          </span>
          {branchName ? <span>{branchName}</span> : null}
          <span className="font-numeric tabular-nums">{relativeTime(row.created_at)}</span>
        </span>
      </span>
    </>
  );
}

const OPEN_CLASS =
  "relative flex min-w-0 flex-1 items-start gap-3 px-4 py-3 text-left outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 aria-disabled:cursor-default";

export function OpenControl({ row, branchName, fails, onOpen }: { row: Notification; branchName: string; fails: boolean; onOpen?: () => void }) {
  const open = useOpenRow(row, { fails, onOpen });
  if (open.href !== null) {
    return (
      <Link href={open.href} onClick={open.onLinkClick} aria-disabled={open.waiting || undefined} className={OPEN_CLASS}>
        <RowBody row={row} branchName={branchName} />
      </Link>
    );
  }
  return (
    <button type="button" aria-expanded={open.expanded} aria-disabled={open.waiting || undefined} onClick={open.onButtonClick} className={OPEN_CLASS}>
      <RowBody row={row} branchName={branchName} expanded={open.expanded} />
    </button>
  );
}

/** The amounts in a message stand out: $16.00, ៛20,500 */
const FIGURE = /([$៛]\s?\d[\d,]*(?:\.\d+)?)/;

function Figures({ text }: { text: string }) {
  return (
    <>
      {text.split(FIGURE).map((part, index) =>
        index % 2 === 1 ? (
          <span key={index} className="font-numeric font-semibold tabular-nums text-foreground">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}

const ENTRY_CLASS =
  "flex min-w-0 flex-1 items-start gap-4 rounded-md py-3.5 pr-2 pl-4 text-left outline-none hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 aria-disabled:cursor-default";

/** One entry of the daybook: the time in the margin, the sentence, then its kind and branch. Unread ones carry a flag on the left edge. */
function EntryBody({ row, branchName, expanded }: { row: Notification; branchName: string; expanded: boolean }) {
  const time = formatTime(row.created_at);
  return (
    <>
      <time dateTime={row.created_at} className="hidden w-11 shrink-0 pt-0.5 font-numeric text-sm tabular-nums text-muted-foreground sm:block">
        {time}
      </time>
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className={cn("text-[0.9375rem] leading-snug", row.is_read ? "text-muted-foreground" : "font-medium text-foreground", expanded ? "" : "line-clamp-2")}>
          <Figures text={row.message} />
        </span>
        <span className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-xs text-muted-foreground lg:hidden">
          <span className="inline-flex items-center gap-1.5">
            <KindIcon type={row.alert_type} className="size-3.5" />
            {alertNames[row.alert_type]}
          </span>
          <span>{branchName}</span>
          <span className="font-numeric tabular-nums sm:hidden">{time}</span>
        </span>
      </span>
      {/* On a wide screen the kind and the branch are their own column, like the account column of a ledger */}
      <span className="hidden w-60 shrink-0 flex-col gap-1 pt-0.5 text-xs text-muted-foreground lg:flex">
        <span className="inline-flex items-center gap-1.5 text-sm">
          <KindIcon type={row.alert_type} className="size-3.5 shrink-0" />
          {alertNames[row.alert_type]}
        </span>
        <span className="pl-5">{branchName}</span>
      </span>
    </>
  );
}

function EntryOpen({ row, branchName, fails }: { row: Notification; branchName: string; fails: boolean }) {
  const open = useOpenRow(row, { fails });
  if (open.href !== null) {
    return (
      <Link href={open.href} onClick={open.onLinkClick} aria-disabled={open.waiting || undefined} className={ENTRY_CLASS}>
        <EntryBody row={row} branchName={branchName} expanded={false} />
      </Link>
    );
  }
  return (
    <button type="button" aria-expanded={open.expanded} aria-disabled={open.waiting || undefined} onClick={open.onButtonClick} className={ENTRY_CLASS}>
      <EntryBody row={row} branchName={branchName} expanded={open.expanded} />
    </button>
  );
}

export function PageRow({ row, branchName, fails }: { row: Notification; branchName: string; fails: boolean }) {
  const { run, isWaiting } = useNotificationRows();
  const waiting = isWaiting(row.notification_id);

  function toggle() {
    run({ ids: [row.notification_id], is_read: !row.is_read, fails, failure_text: toasts.rowFailed });
  }

  return (
    <li data-row={row.notification_id} data-read={row.is_read} className="relative flex items-start">
      {row.is_read ? null : (
        <>
          <span aria-hidden="true" data-slot="unread-dot" className="absolute inset-y-2.5 left-0 w-[3px] rounded-full bg-primary" />
          <span className="sr-only">{page.unread}</span>
        </>
      )}
      <EntryOpen row={row} branchName={branchName} fails={fails} />
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon" className="mt-2 size-9 shrink-0 text-muted-foreground" aria-label={fill(page.actionsFor, { name: alertNames[row.alert_type] })} />}
        >
          <MoreHorizontalIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-48">
          <DropdownMenuItem className="h-10" disabled={waiting} onClick={toggle}>
            {row.is_read ? page.markUnread : page.markRead}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
