"use client";

import { useState } from "react";
import { CalendarIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatDay } from "@/lib/format";

export type DateRangeLabels = { trigger: string; from: string; to: string; apply: string; clear: string };

export function DateRangeFilter({ from, to, onApply, labels }: { from: string | null; to: string | null; onApply: (range: { from: string | null; to: string | null }) => void; labels: DateRangeLabels }) {
  const [open, setOpen] = useState(false);
  const [draftFrom, setDraftFrom] = useState(from ?? "");
  const [draftTo, setDraftTo] = useState(to ?? "");
  const active = from !== null || to !== null;
  const text = active ? `${labels.trigger}: ${from ? formatDay(from) : "…"} – ${to ? formatDay(to) : "…"}` : labels.trigger;
  const backwards = draftFrom !== "" && draftTo !== "" && draftTo < draftFrom;
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        // Opening starts from what the URL holds
        if (next) {
          setDraftFrom(from ?? "");
          setDraftTo(to ?? "");
        }
        setOpen(next);
      }}
    >
      <PopoverTrigger render={<Button variant="outline" className="h-10 gap-2 px-3" />}>
        <CalendarIcon aria-hidden="true" className="size-4 text-muted-foreground" />
        <span className="truncate">{text}</span>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-72 flex-col gap-3 p-3">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          {labels.from}
          <Input type="date" value={draftFrom} onChange={(event) => setDraftFrom(event.target.value)} className="h-10" />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          {labels.to}
          <Input type="date" value={draftTo} onChange={(event) => setDraftTo(event.target.value)} className="h-10" />
        </label>
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-10 px-4"
            onClick={() => {
              setDraftFrom("");
              setDraftTo("");
              onApply({ from: null, to: null });
              setOpen(false);
            }}
          >
            {labels.clear}
          </Button>
          <Button
            type="button"
            className="h-10 px-4"
            disabled={backwards}
            onClick={() => {
              onApply({ from: draftFrom || null, to: draftTo || null });
              setOpen(false);
            }}
          >
            {labels.apply}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
