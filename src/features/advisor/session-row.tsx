"use client";

import { useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MoreHorizontalIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatDayMonth, formatTime } from "@/lib/format";
import type { ChatSession } from "@/lib/types/ai-chat";
import { cn } from "@/lib/utils";
import { useAdvisorRows } from "./advisor-rows-provider";
import { fill, list } from "./content";
import { lastActivity, type SessionGroupKey } from "./queries";

export type SessionAction = "rename" | "delete";
export type OnSessionAction = (action: SessionAction, session: ChatSession, trigger: HTMLElement | null) => void;

export function SessionRow({ session, group, onNavigate, onAction }: { session: ChatSession; group: SessionGroupKey; onNavigate?: () => void; onAction: OnSessionAction }) {
  const pathname = usePathname();
  const { resolveSession } = useAdvisorRows();
  const href = `/advisor/${session.session_id}`;
  // A new chat keeps its temporary id in the address bar once it is saved
  const current = pathname === href || (pathname.startsWith("/advisor/") && resolveSession(pathname.slice("/advisor/".length)) === session.session_id);
  const trigger = useRef<HTMLButtonElement>(null);
  const title = session.title ?? "";
  const when = lastActivity(session);
  return (
    <li
      data-row={session.session_id}
      className={cn("group/row relative flex items-center rounded-lg transition-colors", current ? "bg-accent text-accent-foreground" : "hover:bg-muted")}
    >
      <Link
        href={href}
        onNavigate={onNavigate}
        aria-current={current ? "page" : undefined}
        className="flex min-h-10 min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-1.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span data-slot="session-title" title={title} className={cn("min-w-0 flex-1 truncate text-sm", current && "font-medium")}>
          {title}
        </span>
        <span className="shrink-0 font-numeric text-xs text-muted-foreground tabular-nums transition-opacity group-focus-within/row:opacity-0 group-hover/row:opacity-0 group-has-data-popup-open/row:opacity-0 pointer-coarse:hidden">{group === "today" || group === "yesterday" ? formatTime(when) : formatDayMonth(when)}</span>
      </Link>
      <DropdownMenu>
        <DropdownMenuTrigger
          ref={trigger}
          render={<Button variant="ghost" size="icon" className="absolute top-1/2 right-1 size-8 shrink-0 -translate-y-1/2 opacity-0 transition-opacity group-focus-within/row:opacity-100 group-hover/row:opacity-100 focus-visible:opacity-100 data-popup-open:opacity-100 pointer-coarse:static pointer-coarse:size-10 pointer-coarse:translate-y-0 pointer-coarse:opacity-100" aria-label={fill(list.actionsFor, { title })} />}
        >
          <MoreHorizontalIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-40">
          <DropdownMenuItem className="h-10" onClick={() => onAction("rename", session, trigger.current)}>
            {list.rename}
          </DropdownMenuItem>
          <DropdownMenuItem className="h-10" variant="destructive" onClick={() => onAction("delete", session, trigger.current)}>
            {list.delete}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
