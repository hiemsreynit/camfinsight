"use client";

import { useEffect, useRef, useState } from "react";
import { CheckIcon, CopyIcon, PencilIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/lib/types/ai-chat";
import { UserBubble } from "./answer-card";
import { editMessage } from "./content";
import { canSendPrompt, isSavedMessage, PROMPT_MAX } from "./rules";
import type { Asker } from "./use-ask";

/** The user's question, with a pencil to edit it: the edited question replaces its answer and every message after it */
const COPIED_MS = 2000;

export function UserTurn({ message, asker }: { message: ChatMessage; asker: Asker }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(message.user_prompt);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const changed = text.trim() !== message.user_prompt.trim();
  const canSend = changed && canSendPrompt(text) && !asker.busy;

  function start() {
    setText(message.user_prompt);
    setEditing(true);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(message.user_prompt);
    } catch {
      // Clipboard blocked: the confirmation would be false
      return;
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), COPIED_MS);
  }

  function send() {
    if (!canSend) return;
    if (asker.edit(message.message_id, text.trim())) setEditing(false);
  }

  if (!editing) {
    return (
      <div data-slot="user-turn" className="group/user flex flex-col items-end gap-0.5">
        <UserBubble prompt={message.user_prompt} />
        {/* Below the message, with its room kept, so showing it on hover moves nothing */}
        <div className="flex h-8 items-center pointer-coarse:h-10">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={editMessage.copy}
            title={copied ? editMessage.copied : editMessage.copy}
            onClick={copy}
            className={cn("size-8 text-muted-foreground transition-opacity group-hover/user:opacity-100 focus-visible:opacity-100 pointer-coarse:size-10 pointer-coarse:opacity-100", copied ? "opacity-100" : "opacity-0")}
          >
            {copied ? <CheckIcon aria-hidden="true" className="text-success" /> : <CopyIcon aria-hidden="true" />}
          </Button>
          <span role="status" data-slot="copied" className="sr-only">
            {copied ? editMessage.copied : ""}
          </span>
          {isSavedMessage(message.message_id) && !asker.busy ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={editMessage.label}
              title={editMessage.label}
              onClick={start}
              className="size-8 text-muted-foreground opacity-0 transition-opacity group-hover/user:opacity-100 focus-visible:opacity-100 pointer-coarse:size-10 pointer-coarse:opacity-100"
            >
              <PencilIcon aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div data-slot="user-turn-editor" className="ml-auto flex w-full max-w-[80%] flex-col gap-2 rounded-2xl border bg-card p-2 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
      <Textarea
        autoFocus
        aria-label={editMessage.field}
        maxLength={PROMPT_MAX}
        rows={2}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setEditing(false);
          } else if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            send();
          }
        }}
        className="max-h-48 min-h-14 resize-none border-0 bg-transparent px-2 py-1.5 focus-visible:ring-0 dark:bg-transparent"
      />
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="min-w-0 text-xs text-muted-foreground">{editMessage.note}</p>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" onClick={() => setEditing(false)} className="h-9 px-3">
            {editMessage.cancel}
          </Button>
          <Button type="button" disabled={!canSend} onClick={send} className="h-9 px-3">
            {editMessage.save}
          </Button>
        </div>
      </div>
    </div>
  );
}
