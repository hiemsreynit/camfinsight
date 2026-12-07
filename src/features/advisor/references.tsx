"use client";

import { useId } from "react";
import { BookOpenIcon, BuildingIcon, FileTextIcon, ReceiptIcon, ShoppingCartIcon, WalletIcon } from "lucide-react";
import type { ReferenceType, Reference } from "@/lib/types/ai-chat";
import { answer } from "./content";

export const REFERENCE_ICONS: Record<ReferenceType, typeof FileTextIcon> = {
  report: BookOpenIcon,
  invoice: FileTextIcon,
  bill: ReceiptIcon,
  transaction: BuildingIcon,
  sale: ShoppingCartIcon,
  financial_account: WalletIcon,
};

export function References({ references, onOpen }: { references: Reference[]; onOpen: (index: number, opener: HTMLElement) => void }) {
  const heading = useId();
  if (references.length === 0) return null;
  return (
    <section data-slot="references" aria-labelledby={heading} className="flex flex-col gap-2">
      <h3 id={heading} className="text-xs font-medium text-muted-foreground">
        {answer.references}
      </h3>
      <ul className="flex flex-wrap gap-2">
        {references.map((reference, index) => {
          const Icon = REFERENCE_ICONS[reference.type];
          return (
            <li key={`${reference.type}-${reference.label}`} className="flex min-w-0">
              <button
                type="button"
                data-reference={reference.type}
                onClick={(event) => onOpen(index, event.currentTarget)}
                className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-md bg-muted px-2.5 text-xs font-medium outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <Icon aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate">{reference.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
