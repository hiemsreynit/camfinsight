"use client";

import { CheckIcon, InfoIcon, OctagonAlertIcon, SearchXIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ChatMessage } from "@/lib/types/ai-chat";
import { AnswerFooter } from "./answer-footer";
import { AssistantLine } from "./answer-card";
import { AnswerChips } from "./answer-chips";
import { cards } from "./content";
import type { Asker } from "./use-ask";

export function NotEnoughCard({ message }: { message: ChatMessage }) {
  const response = message.model_response!;
  return (
    <div data-slot="status-card" data-card="not-enough" className="flex flex-col gap-3 rounded-xl border border-chart-3/40 bg-chart-3/10 p-4">
      <AssistantLine time={message.created_at} tinted />
      <AnswerChips response={response} />
      <div className="flex gap-3">
        <SearchXIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-chart-3" />
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="text-base font-semibold">{cards.notEnoughTitle}</h3>
          <p data-slot="reason" className="text-sm">
            {response.reason}
          </p>
        </div>
      </div>
      {response.available.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <h4 className="text-xs font-medium">{cards.available}</h4>
          <ul className="flex flex-col gap-1">
            {response.available.map((row) => (
              <li key={row.text} data-available={row.is_available} className="flex items-center gap-2 text-sm">
                {row.is_available ? <CheckIcon aria-hidden="true" className="size-4 text-success" /> : <XIcon aria-hidden="true" className="size-4" />}
                <span className="sr-only">{row.is_available ? cards.availableYes : cards.availableNo}: </span>
                {row.text}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <AnswerFooter message={message} copyable={false} />
    </div>
  );
}

export function RefusalCard({ message }: { message: ChatMessage }) {
  const response = message.model_response!;
  const noChange = response.answer === cards.noChange;
  return (
    <div data-slot="status-card" data-card="refusal" className="flex flex-col gap-3 rounded-xl border border-primary/25 bg-accent p-4 text-accent-foreground">
      <AssistantLine time={message.created_at} tinted />
      <div className="flex gap-3">
        <InfoIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
        <div className="flex min-w-0 flex-col gap-1 text-foreground">
          {noChange ? <h3 className="text-base font-semibold">{cards.noChangeTitle}</h3> : null}
          <p data-slot="answer-text" className="text-sm whitespace-pre-wrap wrap-anywhere">
            {response.answer}
          </p>
        </div>
      </div>
    </div>
  );
}

export function ErrorCard({ message, asker }: { message: ChatMessage; asker: Asker }) {
  return (
    <div data-slot="status-card" data-card="error" className="flex flex-col gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4">
      <AssistantLine time={message.created_at} tinted />
      <div className="flex gap-3">
        <OctagonAlertIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-destructive" />
        <p className="text-sm font-medium">{message.model_response?.error?.message ?? cards.error}</p>
      </div>
      <div>
        <Button type="button" variant="outline" disabled={asker.busy} onClick={() => asker.retry(message.message_id)} className="h-10 px-4">
          {cards.tryAgain}
        </Button>
      </div>
    </div>
  );
}
