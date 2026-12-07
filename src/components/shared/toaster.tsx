"use client";

import { Toast } from "@base-ui/react/toast";
import { AlertTriangleIcon, CheckCircle2Icon, OctagonAlertIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { isStaleDeployError, reloadForNewVersion } from "@/lib/stale-deploy";

export const toastManager = Toast.createToastManager();

export const TOAST_MS = 5000;

export type ToastTone = "success" | "warning" | "error";

/** When each message was last shown: one failing call made by several parts of a page must not stack the same toast five times */
const lastShown = new Map<string, number>();

export function notify({ title, text, tone = "success" }: { title: string; text?: string; tone?: ToastTone }) {
  const key = `${tone}|${title}|${text ?? ""}`;
  const now = Date.now();
  if (now - (lastShown.get(key) ?? 0) < TOAST_MS) return undefined;
  lastShown.set(key, now);
  // A tab older than the last deploy: reload onto the new version instead of showing Next's message
  if (tone === "error" && (isStaleDeployError(title) || isStaleDeployError(text)) && reloadForNewVersion()) return undefined;
  return toastManager.add({
    title,
    description: text,
    timeout: TOAST_MS,
    priority: tone === "error" ? "high" : "low",
    data: { tone },
  });
}

const icons = { success: CheckCircle2Icon, warning: AlertTriangleIcon, error: OctagonAlertIcon } as const;
const iconColour = { success: "text-success", warning: "text-chart-3", error: "text-destructive" } as const;

function ToastList({ closeLabel }: { closeLabel: string }) {
  const { toasts } = Toast.useToastManager<{ tone: ToastTone }>();
  return toasts.map((toast) => {
    const tone = toast.data?.tone ?? "success";
    const Icon = icons[tone];
    return (
      <Toast.Root
        key={toast.id}
        toast={toast}
        data-slot="toast"
        data-tone={tone}
        className={cn(
          "pointer-events-auto flex w-full items-start gap-3 rounded-xl border bg-popover p-4 text-popover-foreground shadow-lg wrap-anywhere",
          "motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2",
        )}
      >
        <Icon aria-hidden="true" className={cn("mt-0.5 size-5 shrink-0", iconColour[tone])} />
        <Toast.Content className="flex min-w-0 flex-1 flex-col gap-0.5">
          <Toast.Title className="text-sm font-medium" />
          <Toast.Description className="text-sm text-muted-foreground" />
        </Toast.Content>
        <Toast.Close
          aria-label={closeLabel}
          render={<Button variant="ghost" size="icon" className="-my-1 -mr-1 size-10 shrink-0" />}
        >
          <XIcon aria-hidden="true" />
        </Toast.Close>
      </Toast.Root>
    );
  });
}

export function Toaster({ closeLabel, children }: { closeLabel: string; children: React.ReactNode }) {
  return (
    <Toast.Provider toastManager={toastManager} timeout={TOAST_MS} limit={5}>
      {children}
      <Toast.Portal>
        <Toast.Viewport className="pointer-events-none fixed right-0 bottom-0 z-[60] flex w-full max-w-md flex-col gap-2 p-4 sm:right-4 sm:bottom-4 sm:p-0">
          <ToastList closeLabel={closeLabel} />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}
