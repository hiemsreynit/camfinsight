"use client";

import { createContext, useContext, useRef, useState } from "react";
import { AlertCircleIcon, MessagesSquareIcon, MenuIcon, MessageSquarePlusIcon, XIcon } from "lucide-react";
import { useViewer } from "@/components/layout/use-viewer";
import { EmptyState } from "@/components/shared/empty-state";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import type { ChatSession } from "@/lib/types/ai-chat";
import { useAdvisorRows } from "./advisor-rows-provider";
import { frame, list } from "./content";
import { DeleteDialog, type DeleteState } from "./delete-dialog";
import { COLUMNS, columnsFor, FrameHeading, ListSkeleton, WORKSPACE } from "./advisor-skeleton";
import { cn } from "@/lib/utils";
import { RenameDialog, type RenameState } from "./rename-dialog";
import { SessionList } from "./session-list";

type FrameValue = { ready: boolean };
const FrameContext = createContext<FrameValue | null>(null);

export function useFrame(): FrameValue {
  const value = useContext(FrameContext);
  if (!value) throw new Error("useFrame needs the AdvisorFrame of the advisor layout");
  return value;
}

export function AdvisorFrame({ children }: { children: React.ReactNode }) {
  const root = useFocusOnArrival();
  const viewer = useViewer(null);
  const { status, reloadSessions } = useAdvisorRows();
  const state = viewer.ready ? status : "loading";
  const [query, setQuery] = useState("");
  // Desktop only: collapsed by default so the chat gets the whole width
  const [listOpen, setListOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useTransientDialog(false);
  const [rename, setRename] = useTransientDialog<RenameState>(null);
  const [remove, setRemove] = useTransientDialog<DeleteState>(null);
  const afterSheet = useRef<(() => void) | null>(null);

  function onAction(action: "rename" | "delete", session: ChatSession, trigger: HTMLElement | null) {
    const open = () => (action === "rename" ? setRename({ session, opener: trigger }) : setRemove({ session, opener: trigger }));
    if (sheetOpen) {
      afterSheet.current = open;
      setSheetOpen(false);
    } else {
      open();
    }
  }

  return (
    <div ref={root} data-slot="advisor-frame" className={WORKSPACE}>
      <FrameHeading />
      {state === "error" ? (
        <EmptyState icon={<AlertCircleIcon />} title={frame.loadFailed}>
          <Button
            type="button"
            variant="outline"
            className="h-10 px-4"
            onClick={reloadSessions}
          >
            {frame.tryAgain}
          </Button>
        </EmptyState>
      ) : (
        <div className={cn(COLUMNS, columnsFor(listOpen))}>
          <aside data-slot="session-list" id="advisor-session-list" className="hidden min-h-0 flex-col gap-2 overflow-hidden md:flex">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-10 shrink-0 bg-card hover:bg-muted"
              aria-expanded={listOpen}
              aria-controls="advisor-session-list"
              aria-label={listOpen ? frame.hideList : frame.showList}
              title={listOpen ? frame.hideList : frame.showList}
              onClick={() => setListOpen((open) => !open)}
            >
              <MenuIcon aria-hidden="true" />
            </Button>
            {listOpen ? (
              state === "loading" ? (
                <ListSkeleton />
              ) : (
                <SessionList query={query} onQuery={setQuery} onAction={onAction} className="flex-1 rounded-xl border bg-card p-3" />
              )
            ) : (
              <Link href="/advisor" aria-label={list.newConversation} title={list.newConversation} className={cn(buttonVariants({ variant: "outline", size: "icon" }), "size-10 shrink-0 bg-card hover:bg-muted")}>
                <MessageSquarePlusIcon aria-hidden="true" />
              </Link>
            )}
          </aside>
          <div className="flex min-h-0 min-w-0 flex-col gap-4">
            <div className="shrink-0 md:hidden">
              <Sheet open={sheetOpen} onOpenChange={setSheetOpen} onOpenChangeComplete={(open) => {
                if (!open && afterSheet.current) {
                  const next = afterSheet.current;
                  afterSheet.current = null;
                  next();
                }
              }}>
                <SheetTrigger render={<Button type="button" variant="outline" className="h-10 gap-2 px-4" />}>
                  <MessagesSquareIcon aria-hidden="true" />
                  {frame.conversations}
                </SheetTrigger>
                <SheetContent side="left" showCloseButton={false} className="gap-0 p-4">
                  <SheetTitle className="pb-3 pr-12 text-base font-semibold">{frame.conversations}</SheetTitle>
                  <SheetClose render={<Button variant="ghost" size="icon" aria-label={list.closeSheet} className="absolute top-3 right-3 size-10" />}>
                    <XIcon aria-hidden="true" />
                  </SheetClose>
                  {state === "loading" ? (
                    <ListSkeleton />
                  ) : (
                    <SessionList query={query} onQuery={setQuery} onNavigate={() => setSheetOpen(false)} onAction={onAction} className="min-h-0 flex-1" />
                  )}
                </SheetContent>
              </Sheet>
            </div>
            <FrameContext value={{ ready: state === "ready" }}>{children}</FrameContext>
          </div>
        </div>
      )}
      <RenameDialog state={rename} onClose={() => setRename(null)} />
      <DeleteDialog state={remove} onClose={() => setRemove(null)} />
    </div>
  );
}
