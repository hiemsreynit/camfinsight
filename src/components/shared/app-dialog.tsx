"use client";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export function AppDialog({
  open,
  onOpenChange,
  pending = false,
  closeLabel,
  title,
  description,
  initialFocus,
  finalFocus,
  icon,
  logo,
  iconTone = "primary",
  divider = true,
  children,
  footer,
  className,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pending?: boolean;
  closeLabel: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** The control that takes focus when it opens, when that isn't the first one (a form's first field to fill) */
  initialFocus?: React.ComponentProps<typeof DialogContent>["initialFocus"];
  finalFocus?: React.ComponentProps<typeof DialogContent>["finalFocus"];
  /** A lucide icon for the tile at the left of the title; it is decorative */
  icon?: React.ReactNode;
  /** A provider's logo, on its own line above the title instead of the square tile: for a wordmark too wide for the tile. It is decorative: the title names it */
  logo?: React.ReactNode;
  /** The tile's colour: brand (default), red for something that deletes, cancels or reverses, amber for a warning */
  iconTone?: "primary" | "destructive" | "warning";
  /** The lines around the header (with an icon) and the footer's grey band; false for a short dialog that reads better without them */
  divider?: boolean;
  children?: React.ReactNode;
  /** The buttons; a dialog whose form holds its own buttons passes none */
  footer?: React.ReactNode;
  className?: string;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => (pending && !next ? undefined : onOpenChange(next))}>
      <DialogContent
        showCloseButton={false}
        initialFocus={initialFocus}
        finalFocus={finalFocus}
        className={cn("max-h-[calc(100dvh-2rem)] gap-4 overflow-y-auto p-5 wrap-anywhere sm:max-w-md", className)}
      >
        <DialogPrimitive.Close
          disabled={pending}
          aria-label={closeLabel}
          render={<Button variant="ghost" size="icon" className="absolute top-3 right-3 size-10" />}
        >
          <XIcon aria-hidden="true" />
        </DialogPrimitive.Close>
        <DialogHeader
          className={cn(
            "pr-10",
            logo ? cn("-mx-5 flex-col gap-3 px-5 pr-14", divider ? "border-b pb-4" : "pb-0") : icon ? cn("-mx-5 flex-row items-start gap-3 px-5 pr-14", divider ? "border-b pb-4" : "pb-0") : undefined,
          )}
        >
          {logo ? (
            <span aria-hidden="true" data-slot="dialog-logo" className="flex h-10 items-center">
              {logo}
            </span>
          ) : icon ? (
            <span aria-hidden="true" data-slot="dialog-icon" className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg [&_svg]:size-5", { primary: "bg-accent text-primary", destructive: "bg-destructive/10 text-destructive", warning: "bg-chart-3/15 text-chart-3" }[iconTone])}>
              {icon}
            </span>
          ) : null}
          <div className={cn("flex min-w-0 flex-col gap-2", logo ? "gap-1" : icon ? "gap-1 pt-0.5" : undefined)}>
            <DialogTitle className="text-base font-semibold">{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </div>
        </DialogHeader>
        {children}
        {footer ? <DialogFooter className={cn("-mx-5 -mb-5 p-5", !divider && "border-t-0 bg-transparent pt-1")}>{footer}</DialogFooter> : null}
      </DialogContent>
    </Dialog>
  );
}

/** A titled line of a dialog's list ("History is kept" and its sentence). A `div`: the caller puts it in its own `li`, which may also hold an icon */
export function Point({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-sm font-medium text-foreground">{title}</span>
      <span className="text-sm text-muted-foreground">{children}</span>
    </div>
  );
}
