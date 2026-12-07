import { InfoIcon, SparklesIcon } from "lucide-react";
import type { AnswerNote } from "@/lib/types/ai-chat";
import { answer } from "./content";

export function AnswerNotes({ notes }: { notes: AnswerNote[] }) {
  if (notes.length === 0) return null;
  return (
    <ul data-slot="answer-notes" className="flex flex-col gap-2">
      {notes.map((note) =>
        note.kind === "insight" ? (
          <li key={note.text} data-note="insight" className="flex flex-col gap-1 rounded-lg border border-primary/25 bg-accent p-3 text-accent-foreground">
            <span className="flex items-center gap-1.5 text-xs font-semibold">
              <SparklesIcon aria-hidden="true" className="size-3.5" />
              {answer.insight}
            </span>
            {note.title ? <span className="text-sm font-medium">{note.title}</span> : null}
            <span className="text-sm text-foreground">{note.text}</span>
          </li>
        ) : (
          <li key={note.text} data-note="info" className="flex gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm">
            <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <span>
              {note.title ? <span className="font-medium">{note.title} </span> : null}
              {note.text}
            </span>
          </li>
        ),
      )}
    </ul>
  );
}
