"use client";

import { useSortable } from "@dnd-kit/react/sortable";
import { cn } from "@/lib/utils";
import { CardHandle, CardHide } from "./card-handle";
import type { Group } from "./layout-store";

export function SortableCard({
  id,
  group,
  index,
  label,
  describedBy,
  onHide,
  className,
  toolbarClassName,
  children,
}: {
  id: string;
  group: Group;
  index: number;
  label: string;
  describedBy: string;
  onHide: () => void;
  className?: string;
  /** Moves the floating toolbar, for a card with its own control in the top-right corner */
  toolbarClassName?: string;
  /** `handle`: the card's own controls (hide, then move), placed in its header */
  children: (handle: React.ReactNode) => React.ReactNode;
}) {
  const { ref, handleRef, isDragging } = useSortable({ id, index, group, type: group, accept: group });
  return (
    <div
      ref={ref}
      data-card={id}
      data-dragging={isDragging ? "true" : undefined}
      className={cn("group relative min-w-0 rounded-xl [&>*]:h-full", isDragging && "z-10", className)}
    >
      {children(
        // A floating toolbar in the card's corner on hover or focus, so it never takes room from the header; on
        // touch screens (no hover) it sits in the header, always shown
        <span className={cn("flex shrink-0 items-center pointer-fine:absolute pointer-fine:top-0 pointer-fine:right-4 pointer-fine:-translate-y-1/2 pointer-fine:z-10 pointer-fine:gap-0.5 pointer-fine:rounded-lg pointer-fine:border pointer-fine:bg-card pointer-fine:p-0.5 pointer-fine:opacity-0 pointer-fine:shadow-md pointer-fine:transition-opacity pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-within:opacity-100 motion-reduce:transition-none", toolbarClassName)}>
          <CardHide card={label} onHide={onHide} />
          <CardHandle card={label} describedBy={describedBy} handleRef={handleRef} />
        </span>,
      )}
    </div>
  );
}
