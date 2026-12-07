"use client";

import { TriangleAlertIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { Button } from "@/components/ui/button";
import { common, importFlow, m } from "../content";

export function LeaveGuard({ active }: { active: boolean }) {
  const router = useRouter();
  const [target, setTarget] = useState<string | null>(null);
  // The link that was pressed: it is pressed again once the user decides, so the link's own work runs (the phone menu closes)
  const pressed = useRef<HTMLAnchorElement | null>(null);
  const bypass = useRef(false);

  useEffect(() => {
    if (!active) return;
    function onClick(event: MouseEvent) {
      if (bypass.current || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      // A move inside the same import (the step's own links) isn't leaving it
      if (url.pathname === window.location.pathname) return;
      event.preventDefault();
      event.stopPropagation();
      pressed.current = anchor;
      setTarget(`${url.pathname}${url.search}`);
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [active]);

  const go = () => {
    const to = target;
    const anchor = pressed.current;
    setTarget(null);
    if (anchor?.isConnected) {
      bypass.current = true;
      anchor.click();
      bypass.current = false;
    } else if (to) router.push(to);
  };
  return (
    <AppDialog
      icon={<TriangleAlertIcon />}
      iconTone="warning"
      open={target !== null}
      onOpenChange={(open) => !open && setTarget(null)}
      pending={false}
      closeLabel={common.close}
      title={importFlow.leaveTitle}
      description={m.M72}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" onClick={() => setTarget(null)}>
            {importFlow.stay}
          </Button>
          <Button type="button" className="h-10 px-4" onClick={go}>
            {importFlow.leave}
          </Button>
        </>
      }
    />
  );
}
