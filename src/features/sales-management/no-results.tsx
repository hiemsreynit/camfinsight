"use client";

import { SearchXIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { fill, labels, messages } from "./content";

export function NoResults({ records, search, onClear }: { records: string; search: string; onClear: () => void }) {
  const text = search.trim();
  return (
    <EmptyState
      icon={<SearchXIcon />}
      title={fill(text === "" ? messages.noMatch.filtersOnly : messages.noMatch.withSearch, { records, search: text })}
      text={messages.noMatch.text}
    >
      <Button type="button" variant="outline" className="h-10 px-4" onClick={onClear}>
        {labels.clearFilters}
      </Button>
    </EmptyState>
  );
}
