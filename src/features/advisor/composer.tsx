"use client";

import { useEffect, useRef } from "react";
import { SendIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatWhole } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useVoiceInput } from "./voice-input";
import { canSendPrompt, COUNTER_FROM, PROMPT_MAX } from "./rules";
import { composer, fill } from "./content";
import type { Asker } from "./use-ask";

export function Composer({ asker, focusOnMount = false }: { asker: Asker; focusOnMount?: boolean }) {
  const { ask, busy, limited, draft, setDraft } = asker;
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (focusOnMount) box.current?.focus();
  }, [focusOnMount]);
  const length = Array.from(draft).length;
  const voiceInput = useVoiceInput({
    disabled: busy,
    // The words are added to what's already typed, then the box takes focus so they can be checked and sent
    onText: (text) => {
      setDraft((draft.trim() ? `${draft.trimEnd()} ${text}` : text).slice(0, PROMPT_MAX));
      requestAnimationFrame(() => box.current?.focus());
    },
  });
  const canSend = canSendPrompt(draft) && !busy && voiceInput.phase === "idle";

  return (
    <div data-slot="composer" className="flex flex-col gap-1.5">
      <div className="flex items-end gap-2 rounded-xl border bg-card p-2 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
        <Textarea
          ref={box}
          aria-label={composer.placeholder}
          placeholder={composer.placeholder}
          maxLength={PROMPT_MAX}
          rows={1}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            ask(draft);
          }}
          className="max-h-40 min-h-10 resize-none border-0 bg-transparent px-2 py-2 focus-visible:ring-0 dark:bg-transparent"
        />
        {voiceInput.button}
        <Button type="button" size="icon" aria-label={composer.send} disabled={!canSend} onClick={() => ask(draft)} className="size-10 shrink-0">
          <SendIcon aria-hidden="true" />
        </Button>
      </div>
      <div className="flex min-h-5 flex-col gap-1 px-1">
        <p role="status" className={cn("text-sm", voiceInput.status?.tone === "problem" ? "text-destructive" : "text-muted-foreground", !voiceInput.status && "sr-only")}>
          {voiceInput.status?.tone === "busy" ? <span aria-hidden="true" className="mr-1.5 inline-block size-2 animate-pulse rounded-full bg-destructive motion-reduce:animate-none" /> : null}
          {voiceInput.status?.text}
        </p>
        {limited ? (
          <p role="alert" className="text-sm text-destructive">
            {composer.limit}
          </p>
        ) : null}
        {length >= COUNTER_FROM ? <p className="text-right text-xs text-muted-foreground tabular-nums">{fill(composer.counter, { count: formatWhole(length) })}</p> : null}
      </div>
    </div>
  );
}
