"use client";

import { Loader2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PendingButton({
  pending = false,
  pendingLabel,
  compact = false,
  className,
  children,
  disabled,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "size"> & { pending?: boolean; pendingLabel?: string; compact?: boolean }) {
  return (
    <Button
      type="submit"
      size="lg"
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={cn(
        compact ? "h-10 px-4 text-sm" : "h-12 w-full text-base",
        pending ? "disabled:opacity-100" : "disabled:bg-secondary disabled:text-muted-foreground disabled:opacity-100",
        className,
      )}
      {...props}
    >
      {pending ? <Loader2Icon aria-hidden="true" className="motion-safe:animate-spin" /> : null}
      {pending ? (pendingLabel ?? children) : children}
    </Button>
  );
}
