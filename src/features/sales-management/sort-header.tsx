"use client";

import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import { TableHead } from "@/components/ui/table";
import { fill, labels } from "./content";
import { cn } from "@/lib/utils";

export function SortHeader({
  label,
  active,
  order,
  align = "left",
  onSort,
}: {
  label: string;
  active: boolean;
  order: "asc" | "desc";
  align?: "left" | "right";
  onSort: (order: "asc" | "desc") => void;
}) {
  const next = active && order === "asc" ? "desc" : "asc";
  return (
    <TableHead scope="col" aria-sort={active ? (order === "asc" ? "ascending" : "descending") : "none"} className={align === "right" ? "text-right" : undefined}>
      <button
        type="button"
        title={fill(next === "asc" ? labels.sortAscending : labels.sortDescending, { column: label })}
        onClick={() => onSort(next)}
        className={cn(
          "-mx-2 inline-flex h-10 items-center gap-1 rounded-md px-2 text-left font-medium outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
          "text-foreground",
          align === "right" && "flex-row-reverse",
        )}
      >
        {label}
        {active ? order === "asc" ? <ArrowUpIcon aria-hidden="true" className="size-3.5" /> : <ArrowDownIcon aria-hidden="true" className="size-3.5" /> : <span aria-hidden="true" className="size-3.5" />}
      </button>
    </TableHead>
  );
}
