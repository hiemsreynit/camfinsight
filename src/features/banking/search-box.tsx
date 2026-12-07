"use client";

import { SearchIcon } from "lucide-react";
import { useState } from "react";
import { Input } from "@/components/ui/input";

export function SearchBox({ label, q, onSearch, className = "sm:max-w-xs" }: { label: string; q: string; onSearch: (text: string) => void; className?: string }) {
  const [text, setText] = useState(q);
  const [seen, setSeen] = useState(q);
  if (q !== seen) {
    setSeen(q);
    if (q === "") setText("");
  }
  return (
    <div className={`relative w-full ${className}`}>
      <SearchIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        aria-label={label}
        placeholder={label}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          onSearch(event.target.value);
        }}
        className="h-10 pl-9 text-sm md:text-sm"
      />
    </div>
  );
}
