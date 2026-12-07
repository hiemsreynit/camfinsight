"use client";

import { Loader2Icon, SparklesIcon, SquareIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AssistantLine, UserBubble } from "./answer-card";
import { working as copy } from "./content";
import type { Working } from "./advisor-rows-provider";

export function WorkingTurn({ work, onStop }: { work: Working; onStop: () => void }) {
  return (
    <div data-turn="working" data-slot="working-turn" className="flex flex-col gap-3">
      <UserBubble prompt={work.user_prompt} />
      <div className="flex flex-col gap-3">
        <AssistantLine time={null} />
        {work.model_response.answer ? (
          <p data-slot="answer-text" className="text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">
            {work.model_response.answer}
          </p>
        ) : (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2Icon aria-hidden="true" className="size-4 motion-safe:animate-spin" />
            {copy.status}
          </p>
        )}
        {work.visual ? (
          <p data-slot="visual-status" role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <SparklesIcon aria-hidden="true" className="size-4 text-primary motion-safe:animate-pulse" />
            <span className="motion-safe:animate-pulse">{copy.visual}</span>
          </p>
        ) : null}
        <div>
          <Button type="button" variant="outline" onClick={onStop} className="h-10 gap-2 px-4">
            <SquareIcon aria-hidden="true" />
            {copy.stop}
          </Button>
        </div>
      </div>
    </div>
  );
}
