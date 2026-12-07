"use client";

import { SparklesIcon } from "lucide-react";
import { formatTime } from "@/lib/format";
import type { ChatMessage } from "@/lib/types/ai-chat";
import { AnswerChart } from "./charts/answer-chart";
import { AnswerChips } from "./answer-chips";
import { AnswerFooter } from "./answer-footer";
import { AnswerHighlights } from "./answer-highlights";
import { AnswerNotes } from "./answer-notes";
import { AnswerTable } from "./answer-table";
import { ComparisonTable, isComparisonTable } from "./comparison-table";
import { answer, working } from "./content";
import { References } from "./references";
import { ErrorCard, NotEnoughCard, RefusalCard } from "./status-cards";
import type { Asker } from "./use-ask";

export function UserBubble({ prompt }: { prompt: string }) {
  return (
    <div data-slot="user-bubble" className="ml-auto max-w-[80%] rounded-2xl rounded-br-sm bg-muted px-4 py-2.5 text-sm whitespace-pre-wrap text-foreground wrap-anywhere">
      {prompt}
    </div>
  );
}

export function AssistantLine({ time, tinted = false }: { time: string | null; tinted?: boolean }) {
  return (
    <div data-slot="assistant-line" className="flex flex-wrap items-center gap-2 text-sm">
      <span aria-hidden="true" className="flex size-6 items-center justify-center rounded-full bg-accent text-accent-foreground">
        <SparklesIcon className="size-3.5" />
      </span>
      <span className="font-medium">{answer.assistant}</span>
      <span className={tinted ? "text-xs text-foreground" : "text-xs text-muted-foreground"}>{time === null ? working.status : formatTime(time)}</span>
    </div>
  );
}

function AnswerCard({ message, onOpenReference }: { message: ChatMessage; onOpenReference: OnOpenReference }) {
  const response = message.model_response!;
  return (
    <div data-slot="answer-card" className="flex flex-col gap-3">
      <AssistantLine time={message.created_at} />
      <AnswerChips response={response} />
      <p data-slot="answer-text" className="text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">
        {response.answer}
      </p>
      <AnswerHighlights response={response} />
      {response.answer_format === "chart" ? <AnswerChart response={response} /> : null}
      {/* A period comparison keeps its table under the chart: the exact amounts and each change */}
      {isComparisonTable(response.table) ? <ComparisonTable response={response} /> : response.answer_format === "table" ? <AnswerTable response={response} /> : null}
      <AnswerNotes notes={response.notes} />
      <References references={response.references} onOpen={(index, opener) => onOpenReference(message, index, opener)} />
      <AnswerFooter message={message} copyable />
    </div>
  );
}

export type OnOpenReference = (message: ChatMessage, index: number, opener: HTMLElement) => void;

export function AssistantMessage({ message, asker, onOpenReference }: { message: ChatMessage; asker: Asker; onOpenReference: OnOpenReference }) {
  const response = message.model_response;
  if (!response) return null;
  return (
    <div data-turn={message.message_id} data-status={message.status} className="flex flex-col gap-3">
      {message.status === "ANSWERED" ? (
        <AnswerCard message={message} onOpenReference={onOpenReference} />
      ) : message.status === "ERROR" ? (
        <ErrorCard message={message} asker={asker} />
      ) : response.reason !== null ? (
        <NotEnoughCard message={message} />
      ) : (
        <RefusalCard message={message} />
      )}
    </div>
  );
}
