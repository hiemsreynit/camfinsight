"use client";

import { useState } from "react";
import { CheckIcon, ChevronDownIcon, SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type SearchFilterOption = { value: string; label: string };

/** Rows drawn at once: a business can have thousands of customers; typing narrows the list */
const LIMIT = 100;

/**
 * A filter button that looks like `FilterMenu` (outline button, chevron, tinted once narrowed) and, like it, reads "Customer: All customers" when unfiltered but whose menu has a
 * search box, for lists too long to scroll: customers. `options[0]` is the "All …" choice.
 */
export function SearchFilterMenu({
  triggerLabel,
  value,
  options,
  onChange,
  searchLabel,
  noMatch,
}: {
  /** The button's accessible name, e.g. "Customer: All customers" */
  triggerLabel: string;
  value: string;
  options: SearchFilterOption[];
  onChange: (value: string) => void;
  searchLabel: string;
  noMatch: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selected = options.find((option) => option.value === value);
  const narrowed = selected !== undefined && value !== (options[0]?.value ?? "");
  const needle = query.trim().toLowerCase();
  const matches = options.filter((option) => option.label.toLowerCase().includes(needle)).slice(0, LIMIT);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger
        aria-label={triggerLabel}
        data-filtered={narrowed ? "" : undefined}
        render={<Button variant="outline" className={cn("h-10 w-full gap-2 px-3 sm:w-auto sm:max-w-56", narrowed && "border-primary/40 bg-accent/60 text-accent-foreground hover:bg-accent")} />}
      >
        <span className="truncate">{triggerLabel}</span>
        <ChevronDownIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 gap-2 p-1.5">
        <div className="relative">
          <SearchIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label={searchLabel}
            placeholder={searchLabel}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                event.currentTarget.closest("[data-slot=popover-content]")?.querySelector<HTMLElement>("[role=option]")?.focus();
              }
            }}
            className="h-10 pl-8 text-sm md:text-sm"
          />
        </div>
        <div role="listbox" aria-label={searchLabel} className="flex max-h-64 flex-col overflow-y-auto">
          {matches.length === 0 ? (
            <p className="px-2 py-3 text-center text-sm text-muted-foreground">{noMatch}</p>
          ) : (
            matches.map((option) => (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={option.value === value}
                title={option.label}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                onKeyDown={(event) => {
                  const sibling = event.key === "ArrowDown" ? event.currentTarget.nextElementSibling : event.key === "ArrowUp" ? event.currentTarget.previousElementSibling : null;
                  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
                  event.preventDefault();
                  (sibling as HTMLElement | null)?.focus();
                }}
                className="flex min-h-10 w-full items-center gap-2 rounded-md px-2 text-left text-sm outline-none hover:bg-accent focus-visible:bg-accent"
              >
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {option.value === value ? <CheckIcon aria-hidden="true" className="size-4 shrink-0 text-primary" /> : null}
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
