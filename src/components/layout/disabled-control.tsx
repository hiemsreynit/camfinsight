import { cn } from "@/lib/utils";

type Props = Omit<React.ComponentProps<"button">, "type" | "onClick" | "tabIndex" | "title" | "disabled">;

export function DisabledControl({ className, children, ...props }: Props) {
  return (
    <button
      type="button"
      aria-disabled="true"
      tabIndex={-1}
      className={cn("inline-flex h-10 min-w-10 cursor-default items-center gap-2 rounded-lg text-sm text-muted-foreground", className)}
      {...props}
    >
      {children}
    </button>
  );
}
