"use client";

import { Fresh } from "@/components/shared/fresh";
import { formatDate } from "@/lib/format";
import { canSee, rolesFor } from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import { ArrowUpRightIcon, SparklesIcon } from "lucide-react";
import { useFrame } from "./advisor-frame";
import { PageSkeleton } from "./advisor-skeleton";
import { Composer } from "./composer";
import { fill, managerStarters, newChat, ownerStarters } from "./content";
import { firstNameOf } from "./rules";
import { useAsk } from "./use-ask";
import { useSessions } from "./use-sessions";

export function NewChat() {
  return (
    <Fresh>
      <Screen />
    </Fresh>
  );
}

function Screen() {
  const frame = useFrame();
  const { viewer } = useSessions();
  const asker = useAsk(null);
  if (!frame.ready || viewer.user === null) return <PageSkeleton />;
  const starters = canSee(viewer.user, rolesFor("branch_management")) ? ownerStarters : managerStarters;
  const todayIso = new Date().toISOString();
  return (
    <div data-slot="new-chat" className="relative flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain rounded-xl border bg-card">
      {/* Centered in the free space like a chat app's empty state; `my-auto` never clips when it overflows */}
      <div className="mx-auto my-auto flex w-full max-w-3xl flex-col gap-6 p-4 sm:p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-2xl border bg-accent text-accent-foreground">
            <SparklesIcon className="size-6" />
          </span>
          <h2 className="mt-1 text-2xl font-semibold">{fill(newChat.heading, { first_name: firstNameOf(viewer.user.user_name) })}</h2>
          <p className="text-sm text-muted-foreground">{fill(newChat.text, { date: formatDate(todayIso) })}</p>
        </div>
        <ul data-slot="starters" className="mx-auto flex w-full max-w-md flex-col gap-2">
          {starters.map((starter) => (
            <li key={starter} className="flex min-w-0">
              <Button type="button" variant="outline" disabled={asker.busy} onClick={() => asker.ask(starter)} className="h-auto min-h-10 w-full justify-start gap-2.5 px-4 py-2 text-left font-normal whitespace-normal">
                <SparklesIcon aria-hidden="true" className="size-4 shrink-0 text-primary" />
                <span className="min-w-0 flex-1">{starter}</span>
                <ArrowUpRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              </Button>
            </li>
          ))}
        </ul>
        <Composer asker={asker} />
      </div>
    </div>
  );
}
