"use client";

import { useEffect, useRef, useState } from "react";
import { CheckIcon, CopyIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ChatMessage } from "@/lib/types/ai-chat";
import { answer } from "./content";

const COPIED_MS = 2000;

export function AnswerFooter({ message, copyable }: { message: ChatMessage; copyable: boolean }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(message.model_response?.answer ?? "");
    } catch {
      // Clipboard blocked: the confirmation would be false
      return;
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), COPIED_MS);
  }

  return (
    <div data-slot="answer-footer" className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1 pt-1">
      <div className="flex items-center gap-0.5">
        {copyable ? (
          <>
            <Button type="button" variant="ghost" size="icon" aria-label={answer.copy} title={copied ? answer.copied : answer.copy} onClick={copy} className="size-8 text-muted-foreground pointer-coarse:size-10">
              {copied ? <CheckIcon aria-hidden="true" className="text-success" /> : <CopyIcon aria-hidden="true" />}
            </Button>
            <span role="status" data-slot="copied" className="sr-only">
              {copied ? answer.copied : ""}
            </span>
          </>
        ) : null}
      </div>
    </div>
  );
}
