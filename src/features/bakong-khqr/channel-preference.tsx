"use client";

import { useId, useState } from "react";
import { notify } from "@/components/shared/toaster";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { BakongConnection, KhqrChannel } from "@/lib/types/khqr";
import { cn } from "@/lib/utils";
import { savePreferredChannelAction } from "./actions";
import { preference as copy } from "./content";

const OPTIONS: { value: KhqrChannel; label: string; text: string }[] = [
  { value: "BAKONG", label: copy.bakong, text: copy.bakongText },
  { value: "WEBILL365", label: copy.webill365, text: copy.webill365Text },
];

/** Shown when WeBill365 is connected too: which one makes the QR of an invoice */
export function ChannelPreference({ connection, onSaved }: { connection: BakongConnection; onSaved: (next: BakongConnection) => void }) {
  const titleId = useId();
  const [saving, setSaving] = useState(false);

  function choose(next: KhqrChannel) {
    if (next === connection.preferred_channel || saving) return;
    setSaving(true);
    void savePreferredChannelAction(next).then((answer) => {
      setSaving(false);
      if (answer.ok) {
        onSaved(answer.data);
        notify({ title: copy.saved });
      } else {
        notify({ title: answer.message, tone: "error" });
      }
    });
  }

  return (
    <section data-slot="channel-preference" aria-labelledby={titleId} className="flex flex-col gap-3 rounded-xl border bg-card p-5">
      <div className="flex flex-col gap-1">
        <h3 id={titleId} className="text-base font-semibold">
          {copy.title}
        </h3>
        <p className="text-sm text-muted-foreground">{copy.text}</p>
      </div>
      <RadioGroup aria-labelledby={titleId} value={connection.preferred_channel} disabled={saving} onValueChange={(next) => choose(next as KhqrChannel)} className="grid gap-2 sm:grid-cols-2">
        {OPTIONS.map((option) => (
          <label
            key={option.value}
            className={cn(
              "relative flex min-h-14 cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors has-[[data-checked]]:border-primary has-[[data-checked]]:bg-accent/50 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
              saving && "cursor-wait opacity-70",
            )}
          >
            <RadioGroupItem value={option.value} className="mt-0.5" />
            <span className="flex min-w-0 flex-col">
              <span className="text-sm font-medium">{option.label}</span>
              <span className="text-sm text-muted-foreground">{option.text}</span>
            </span>
          </label>
        ))}
      </RadioGroup>
    </section>
  );
}
