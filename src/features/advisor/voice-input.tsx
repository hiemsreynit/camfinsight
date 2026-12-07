"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2Icon, MicIcon, SquareIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { voiceTranscribeAction } from "@/features/sales-management/actions";
import { voiceFile } from "@/features/sales-management/to-wav";
import { MAX_SECONDS, useVoiceRecorder, type VoiceAudio } from "@/features/sales-management/use-voice-recorder";
import { fill, voice } from "./content";

export type VoicePhase = "idle" | "recording" | "writing";
export type VoiceStatus = { text: string; tone: "busy" | "problem" } | null;

/** The AI service says why it couldn't write the question down (voice_service.py); each reason gets its own advice */
function problemOf(code: string, message: string): string {
  if (code === "VOICE_TIMEOUT") return voice.tooLong;
  if (/no speech/i.test(message)) return voice.nothingHeard;
  if (/transcribed reliably/i.test(message)) return voice.unclear;
  if (/khmer speech recognition is not configured/i.test(message)) return voice.noKhmer;
  return voice.failed;
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/**
 * Ask by voice: record, then the question is written into the box (Khmer or English, detected by the AI service).
 * It is never sent on its own: a misheard amount or name would get a confident answer to the wrong question.
 * Returns the microphone button and the status line to show under the box.
 */
export function useVoiceInput({ disabled, onText }: { disabled: boolean; onText: (text: string) => void }) {
  const [writing, setWriting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const onTextRef = useRef(onText);
  useEffect(() => {
    onTextRef.current = onText;
  });

  const recorder = useVoiceRecorder((audio: VoiceAudio) => {
    setWriting(true);
    setProblem(null);
    void (async () => {
      try {
        const form = new FormData();
        form.append("file", await voiceFile(audio.blob, audio.name));
        const result = await voiceTranscribeAction(form);
        const text = result.ok ? result.data.text.trim() : "";
        if (text) onTextRef.current(text);
        else setProblem(result.ok ? voice.nothingHeard : problemOf(result.code, "message" in result ? String(result.message ?? "") : ""));
      } catch {
        setProblem(voice.failed);
      } finally {
        setWriting(false);
        recorder.reset();
      }
    })();
  });

  const phase: VoicePhase = writing ? "writing" : recorder.state === "recording" ? "recording" : "idle";
  const shownProblem = problem ?? (recorder.problem === "mic" ? voice.micBlocked : null);
  const status: VoiceStatus =
    phase === "recording"
      ? { text: fill(voice.listening, { time: clock(recorder.seconds), max: clock(MAX_SECONDS) }), tone: "busy" }
      : phase === "writing"
        ? { text: voice.writing, tone: "busy" }
        : shownProblem
          ? { text: shownProblem, tone: "problem" }
          : null;

  const button = (
    <Button
      type="button"
      size="icon"
      variant={phase === "recording" ? "destructive" : "ghost"}
      aria-label={phase === "recording" ? voice.stop : phase === "writing" ? voice.writing : voice.start}
      title={phase === "recording" ? voice.stop : voice.start}
      disabled={disabled || phase === "writing"}
      onClick={() => {
        setProblem(null);
        if (phase === "recording") recorder.stop();
        else void recorder.start();
      }}
      className={cn("size-10 shrink-0", phase === "idle" && "text-muted-foreground")}
    >
      {phase === "recording" ? (
        <SquareIcon aria-hidden="true" className="fill-current" />
      ) : phase === "writing" ? (
        <Loader2Icon aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
      ) : (
        <MicIcon aria-hidden="true" />
      )}
    </Button>
  );
  return { button, status, phase };
}
