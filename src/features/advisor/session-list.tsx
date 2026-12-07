"use client";

import Link from "next/link";
import { MessageSquarePlusIcon, SearchIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { list } from "./content";
import { groupSessions, searchSessions } from "./queries";
import { SessionRow, type OnSessionAction } from "./session-row";
import { useSessions } from "./use-sessions";

const GROUP_LABELS = { today: list.groupToday, yesterday: list.groupYesterday, previous7: list.groupPrevious7, earlier: list.groupEarlier } as const;

export function SessionList({
  query,
  onQuery,
  onNavigate,
  onAction,
  className,
}: {
  query: string;
  onQuery: (text: string) => void;
  onNavigate?: () => void;
  onAction: OnSessionAction;
  className?: string;
}) {
  const { sessions } = useSessions();
  const shown = searchSessions(sessions, query);
  const groups = groupSessions(shown, new Date().toISOString());
  return (
    <div className={cn("flex min-h-0 flex-col gap-3", className)}>
      <Link href="/advisor" onNavigate={onNavigate} className={cn(buttonVariants({ variant: "outline" }), "h-10 w-full justify-center gap-2 px-4")}>
        <MessageSquarePlusIcon aria-hidden="true" />
        {list.newConversation}
      </Link>
      <div className="relative">
        <SearchIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input type="search" aria-label={list.search} placeholder={list.search} autoComplete="off" value={query} onChange={(event) => onQuery(event.target.value)} className="h-10 pl-9 text-sm md:text-sm" />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {sessions.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">{list.empty}</p>
        ) : groups.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">{list.noMatch}</p>
        ) : (
          <div className="flex flex-col gap-3">
            {groups.map((group) => (
              <section key={group.key} data-group={group.key} className="flex flex-col gap-0.5">
                <h2 className="px-3 pb-1 text-xs font-semibold text-muted-foreground">{GROUP_LABELS[group.key]}</h2>
                <ul className="flex flex-col gap-0.5">
                  {group.sessions.map((session) => (
                    <SessionRow key={session.session_id} session={session} group={group.key} onNavigate={onNavigate} onAction={onAction} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
      <p className="px-1 text-xs text-muted-foreground">{list.footer}</p>
    </div>
  );
}
