"use client";

import { Trash2Icon } from "lucide-react";
import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AppDialog } from "@/components/shared/app-dialog";
import { Button } from "@/components/ui/button";
import type { ChatSession } from "@/lib/types/ai-chat";
import { remove } from "./content";
import { useAdvisorRows } from "./advisor-rows-provider";

export type DeleteState = { session: ChatSession; opener: HTMLElement | null } | null;

export function DeleteDialog({ state, onClose }: { state: DeleteState; onClose: () => void }) {
  const [last, setLast] = useState(state);
  if (state && state !== last) setLast(state);
  const shown = state ?? last;
  const { remove: removeSession, resolveSession } = useAdvisorRows();
  const router = useRouter();
  const pathname = usePathname();
  if (!shown) return null;
  const { session, opener } = shown;

  function confirm() {
    const wasOpen = pathname.startsWith("/advisor/") && resolveSession(pathname.slice("/advisor/".length)) === session.session_id;
    removeSession(session.session_id);
    onClose();
    if (wasOpen) router.replace("/advisor");
  }

  return (
    <AppDialog
      icon={<Trash2Icon />}
      iconTone="destructive"
      closeLabel={remove.close}
      open={state !== null}
      onOpenChange={(open) => !open && onClose()}
      finalFocus={() => (opener && opener.isConnected && opener.offsetParent !== null ? opener : (document.querySelector<HTMLElement>("h1") ?? true))}
      title={remove.title}
      description={remove.subtitle}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" onClick={onClose}>
            {remove.cancel}
          </Button>
          <Button type="button" variant="destructive" className="h-10 px-4" onClick={confirm}>
            {remove.confirm}
          </Button>
        </>
      }
    >
      <p className="text-sm text-muted-foreground">{remove.text}</p>
    </AppDialog>
  );
}
