import { EyeOffIcon, GripVerticalIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { fill, layout } from "./content";

// Shown when the card is hovered or has focus (always on touch screens), so the board stays calm
const reveal = "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100";
const base = "flex size-10 shrink-0 items-center justify-center rounded-lg pointer-fine:size-8 pointer-fine:rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50";

export function CardHandle({ card, describedBy, handleRef }: { card: string; describedBy: string; handleRef: (element: Element | null) => void }) {
  return (
    <button
      type="button"
      ref={handleRef}
      data-slot="card-handle"
      aria-label={fill(layout.handle, { card })}
      aria-describedby={describedBy}
      className={cn(base, reveal, "cursor-grab touch-none active:cursor-grabbing")}
    >
      <GripVerticalIcon aria-hidden="true" className="size-4" />
    </button>
  );
}

/** Takes the card off the board; it comes back from the header's Hidden cards menu */
export function CardHide({ card, onHide }: { card: string; onHide: () => void }) {
  return (
    <button type="button" data-slot="card-hide" aria-label={fill(layout.hide, { card })} title={fill(layout.hide, { card })} onClick={onHide} className={cn(base, reveal, "cursor-pointer")}>
      <EyeOffIcon aria-hidden="true" className="size-4" />
    </button>
  );
}
