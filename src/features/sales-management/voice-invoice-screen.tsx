"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  ArrowRightIcon,
  AudioLinesIcon,
  CheckIcon,
  InfoIcon,
  LoaderCircleIcon,
  MicIcon,
  PauseIcon,
  PlayIcon,
  SparklesIcon,
  SquareIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";
import { useItemRows } from "@/features/item-management/item-rows-provider";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button, buttonVariants } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { VoiceInvoiceDraft, VoiceLanguage } from "@/lib/api/voice";
import { formatDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { useFocusOnArrival } from "@/lib/use-focus";
import { cn } from "@/lib/utils";
import { voiceDraftFromTextAction, voiceTranscribeAction } from "./actions";
import { fill, voicePage as t } from "./content";
import { useSalesRows } from "./sales-rows-provider";
import { voiceFile } from "./to-wav";
import { MAX_SECONDS, useVoiceRecorder, type VoiceAudio } from "./use-voice-recorder";
import { bestMatch } from "./voice-fill";
import { keepVoiceDraft } from "./voice-handoff";

type Language = VoiceLanguage | "auto";
/** record: recording or choosing a file · reading: transcribing · transcript: checking the text (the draft follows) */
type Stage = "record" | "reading" | "transcript";

const clock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

export function VoiceInvoiceScreen() {
  const root = useFocusOnArrival();
  const router = useRouter();
  // Detect by default: "English" sends Whisper only, which can't read Khmer speech; Detect sends Khmer to Gemini
  const [language, setLanguage] = useState<Language>("auto");
  const [stage, setStage] = useState<Stage>("record");
  const [readError, setReadError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState("");
  const [unsure, setUnsure] = useState(false);
  const [heardLanguage, setHeardLanguage] = useState<VoiceLanguage | null>(null);
  const [draft, setDraft] = useState<VoiceInvoiceDraft | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [draftError, setDraftError] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [lastAudio, setLastAudio] = useState<VoiceAudio | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  async function writeDraft(text: string, spoken: VoiceLanguage | null) {
    setDrafting(true);
    setDraftError(false);
    setDraft(null);
    const result = await voiceDraftFromTextAction(text, spoken).catch(() => null);
    setDrafting(false);
    if (result && result.ok) setDraft(result.data);
    else setDraftError(true);
  }

  async function read(audio: VoiceAudio) {
    setLastAudio(audio);
    setStage("reading");
    setReadError(null);
    try {
      const formData = new FormData();
      formData.append("file", await voiceFile(audio.blob, audio.name));
      if (language !== "auto") formData.append("language", language);
      const result = await voiceTranscribeAction(formData);
      if (!result.ok || !result.data.text.trim()) throw new Error(result.ok ? t.readFailed : result.message);
      setTranscript(result.data.text);
      setHeardLanguage(result.data.language ?? (language === "auto" ? null : language));
      setUnsure(Boolean(result.data.language_uncertain));
      setStage("transcript");
      void writeDraft(result.data.text, result.data.language ?? (language === "auto" ? null : language));
    } catch (error) {
      setReadError(error instanceof Error && error.message ? error.message : t.readFailed);
      setStage("record");
    }
  }

  const recorder = useVoiceRecorder((audio) => void read(audio));

  function recordAgain() {
    recorder.reset();
    setStage("record");
    setTranscript("");
    setDraft(null);
    setDraftError(false);
    setEditing(null);
    setReadError(null);
  }

  function review() {
    if (!draft) return;
    if (keepVoiceDraft({ draft: { ...draft, review: { ...draft.review, transcript } }, transcript })) router.push("/sales/invoices/new?from=voice");
    else setReadError(t.handoffFailed);
  }

  const current = stage === "transcript" ? 2 : 1;
  const listening = recorder.state === "recording" || recorder.state === "paused";

  return (
    <div ref={root} className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Breadcrumb aria-label="Breadcrumb">
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href="/sales/invoices" />}>{t.breadcrumbSales}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href="/sales/invoices" />}>{t.breadcrumbInvoices}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{t.title}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
              {t.title}
            </h1>
            <Badge variant="secondary" className="h-6 gap-1 px-2">
              <SparklesIcon aria-hidden="true" />
              {t.badge}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{t.subtitle}</p>
        </div>
      </div>

      <VoiceSteps current={current} />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="voice-recording" className="flex flex-col gap-4 rounded-xl border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="voice-recording" className="text-base font-semibold">
                {stage === "transcript" ? t.yourRecording : t.recording}
              </h2>
              <Select value={language} items={(["en", "km", "auto"] as const).map((value) => ({ value, label: t.languages[value] }))} onValueChange={(next) => next && setLanguage(next as Language)} disabled={listening || stage !== "record"}>
                <SelectTrigger aria-label={t.language} className="h-9 w-auto min-w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>
                  {(["en", "km", "auto"] as const).map((value) => (
                    <SelectItem key={value} value={value}>
                      {t.languages[value]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-4 rounded-xl border p-6">
              <Waveform levels={recorder.levels} tone={listening ? "live" : recorder.state === "done" ? "done" : "idle"} />
              <p className="font-numeric text-xl font-semibold tabular-nums" aria-live="off">
                {clock(recorder.seconds)}
              </p>
              <div className="flex items-center gap-4">
                <IconButton label={t.remove} disabled={recorder.state === "idle" || stage === "reading"} onClick={recordAgain}>
                  <Trash2Icon />
                </IconButton>
                {listening ? (
                  <button type="button" aria-label={t.stopRecording} onClick={recorder.stop} className="flex size-14 items-center justify-center rounded-full bg-destructive text-white shadow-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                    <SquareIcon className="size-5" aria-hidden="true" />
                  </button>
                ) : recorder.state === "done" ? (
                  <button type="button" aria-label={recorder.playing ? t.stopPlay : t.play} onClick={recorder.togglePlay} disabled={!recorder.audio} className="flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50">
                    {recorder.playing ? <PauseIcon className="size-5" aria-hidden="true" /> : <PlayIcon className="size-5" aria-hidden="true" />}
                  </button>
                ) : (
                  <button type="button" aria-label={t.start} onClick={() => void recorder.start()} className="flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                    <MicIcon className="size-5" aria-hidden="true" />
                  </button>
                )}
                {listening ? (
                  <IconButton label={recorder.state === "paused" ? t.resume : t.pause} onClick={recorder.state === "paused" ? recorder.resume : recorder.pause}>
                    {recorder.state === "paused" ? <MicIcon /> : <PauseIcon />}
                  </IconButton>
                ) : (
                  <IconButton label={t.finish} disabled>
                    <CheckIcon />
                  </IconButton>
                )}
              </div>
              <p role="status" className="text-center text-xs text-muted-foreground">
                {stage === "reading" ? t.readingHint : recorder.state === "recording" ? t.listeningHint : recorder.state === "paused" ? t.pausedHint : recorder.state === "done" ? t.finishedHint : fill(t.idleHint, { max: MAX_SECONDS })}
              </p>
            </div>

            {recorder.state === "idle" ? (
              <div className="flex flex-col items-center gap-1">
                <Button type="button" variant="link" className="h-10 p-0 text-sm" onClick={() => fileInput.current?.click()}>
                  <UploadIcon aria-hidden="true" />
                  {t.upload}
                </Button>
                <span className="text-xs text-muted-foreground">{t.uploadHint}</span>
                <input ref={fileInput} type="file" accept="audio/*,.wav,.mp3,.m4a,.ogg,.webm" className="sr-only" tabIndex={-1} aria-label={t.upload} onChange={(event) => { void recorder.pick(event.target.files?.[0]); event.target.value = ""; }} />
              </div>
            ) : null}

            {recorder.problem || readError ? (
              <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
                <span>{recorder.problem === "mic" ? t.micBlocked : recorder.problem === "type" ? t.badFile : recorder.problem === "size" ? t.tooBig : readError}</span>
                {readError && lastAudio ? (
                  <Button type="button" variant="outline" className="h-9 px-3" onClick={() => void read(lastAudio)}>
                    {t.tryAgain}
                  </Button>
                ) : null}
              </div>
            ) : null}

            {stage !== "transcript" ? (
              <div className="flex gap-3 rounded-lg border border-primary/20 bg-accent/40 p-3 text-sm">
                <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
                <div>
                  <p className="font-medium">{t.tipTitle}</p>
                  <p className="text-muted-foreground">{t.tipText}</p>
                </div>
              </div>
            ) : null}
          </section>

          {stage === "transcript" ? (
            <section aria-labelledby="voice-transcript" className="flex flex-col gap-3 rounded-xl border bg-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="voice-transcript" className="text-base font-semibold">
                  {t.transcription}
                </h2>
                <div className="flex items-center gap-2">
                  {heardLanguage ? <Badge variant="outline">{t.languages[heardLanguage]}</Badge> : null}
                  {unsure ? <StatusBadge tone="warning">{t.languageUnsure}</StatusBadge> : null}
                </div>
              </div>
              {editing !== null ? (
                <div className="flex flex-col gap-2">
                  <Textarea aria-label={t.transcriptLabel} value={editing} onChange={(event) => setEditing(event.target.value)} rows={4} maxLength={2000} className="text-sm" />
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="ghost" className="h-9 px-3" onClick={() => setEditing(null)}>
                      {t.cancelEdit}
                    </Button>
                    <Button
                      type="button"
                      className="h-9 px-3"
                      disabled={editing.trim() === "" || drafting}
                      onClick={() => {
                        const text = editing.trim();
                        setTranscript(text);
                        setEditing(null);
                        void writeDraft(text, heardLanguage);
                      }}
                    >
                      {t.updateDraft}
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="rounded-lg bg-muted/50 p-3 text-sm leading-relaxed">
                  <Highlighted text={transcript} draft={draft} />
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <SparklesIcon aria-hidden="true" className="size-3.5 text-primary" />
                  {t.highlighted}
                </p>
                {editing === null ? (
                  <div className="flex gap-4">
                    <Button type="button" variant="link" className="h-auto p-0 text-sm" onClick={() => setEditing(transcript)} disabled={drafting}>
                      {t.editText}
                    </Button>
                    <Button type="button" variant="link" className="h-auto p-0 text-sm" onClick={recordAgain}>
                      {t.recordAgain}
                    </Button>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <DraftPanel stage={stage} listening={listening} drafting={drafting} draftError={draftError} draft={draft} onRetry={() => void writeDraft(transcript, heardLanguage)} />
          <div className="flex gap-3 rounded-xl border bg-accent/40 p-4 text-sm">
            <SparklesIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
            <div>
              <p className="font-medium">{t.savedNoteTitle}</p>
              <p className="text-muted-foreground">{t.savedNoteText}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/sales/invoices" className={cn(buttonVariants({ variant: "outline" }), "h-10 px-4")}>
          {t.cancel}
        </Link>
        {stage === "transcript" ? (
          <Button type="button" className="h-10 px-4" disabled={!draft || drafting || editing !== null} onClick={review}>
            {t.review}
            <ArrowRightIcon aria-hidden="true" />
          </Button>
        ) : (
          <Button type="button" className="h-10 px-4" disabled={!listening || stage === "reading"} onClick={recorder.stop}>
            {stage === "reading" ? <LoaderCircleIcon aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> : <SquareIcon aria-hidden="true" />}
            {stage === "reading" ? t.reading : t.finish}
          </Button>
        )}
      </div>
    </div>
  );
}

/** The four steps: Record and Check transcript happen here, Review and Save in the invoice form */
function VoiceSteps({ current }: { current: 1 | 2 }) {
  return (
    <ol aria-label={t.stepsLabel} className="flex flex-col gap-3 rounded-xl border bg-card px-4 py-3 sm:flex-row sm:items-center sm:gap-0">
      {t.steps.map((label, index) => {
        const step = index + 1;
        const state = step < current ? "done" : step === current ? "current" : "todo";
        return (
          <li key={label} aria-current={state === "current" ? "step" : undefined} className="flex items-center gap-2 sm:flex-1 sm:last:flex-none">
            <span
              aria-hidden="true"
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium",
                state === "done" && "border-primary bg-primary text-primary-foreground",
                state === "current" && "border-primary text-primary ring-2 ring-primary/20",
                state === "todo" && "text-muted-foreground",
              )}
            >
              {state === "done" ? <CheckIcon className="size-3.5" /> : step}
            </span>
            <span className={cn("text-sm whitespace-nowrap", state === "todo" ? "text-muted-foreground" : "font-medium")}>{label}</span>
            {step < t.steps.length ? <span aria-hidden="true" className={cn("mx-3 hidden h-px flex-1 sm:block", step < current ? "bg-primary" : "bg-border")} /> : null}
          </li>
        );
      })}
    </ol>
  );
}

function Waveform({ levels, tone }: { levels: number[]; tone: "idle" | "live" | "done" }) {
  return (
    <div aria-hidden="true" className="flex h-12 items-center gap-[3px]">
      {levels.map((level, index) => (
        <span
          key={index}
          className={cn("w-[3px] rounded-full transition-[height] duration-100", tone === "live" ? "bg-destructive" : tone === "done" ? "bg-primary" : "bg-muted-foreground/30")}
          style={{ height: `${Math.round(8 + level * 40)}px` }}
        />
      ))}
    </div>
  );
}

function IconButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick?: () => void; children: React.ReactNode }) {
  return (
    <Button type="button" variant="outline" size="icon" aria-label={label} disabled={disabled} onClick={onClick} className="size-10 [&_svg]:size-4">
      {children}
    </Button>
  );
}

const PHRASE_LIMIT = 12;
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The transcript with the words the draft used (customer, items, numbers with their unit) in the primary colour */
function Highlighted({ text, draft }: { text: string; draft: VoiceInvoiceDraft | null }) {
  const phrases = [draft?.review?.spoken_customer_name, ...(draft?.invoice_items ?? []).map((line) => line.description)]
    .filter((phrase): phrase is string => Boolean(phrase && phrase.trim().length > 1))
    .slice(0, PHRASE_LIMIT)
    .map(escape);
  const number = String.raw`\$?\d+(?:[.,]\d+)?(?:\s*(?:dollars?|cents?|riels?|usd|khr|cases?|bags?|bottles?|packs?|boxes?|pieces?|cans?|kg|units?))?`;
  const pattern = new RegExp(`(${[...phrases, number].join("|")})`, "gi");
  const parts = text.split(pattern);
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <span key={index} className="font-medium text-primary">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}

function DraftPanel({ stage, listening, drafting, draftError, draft, onRetry }: { stage: Stage; listening: boolean; drafting: boolean; draftError: boolean; draft: VoiceInvoiceDraft | null; onRetry: () => void }) {
  const { rows: sales } = useSalesRows();
  const { rows: items } = useItemRows();

  if (!draft) {
    const busy = stage === "reading" || drafting;
    return (
      <section aria-labelledby="voice-draft" className="flex flex-col gap-4 rounded-xl border bg-card p-5">
        <h2 id="voice-draft" className="text-base font-semibold">
          {t.draftTitle}
        </h2>
        <div role="status" className="flex flex-col items-center gap-2 py-6 text-center">
          <span aria-hidden="true" className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
            {busy ? <LoaderCircleIcon className="size-5 animate-spin motion-reduce:animate-none" /> : <AudioLinesIcon className="size-5" />}
          </span>
          <p className="text-sm font-medium">{draftError ? t.draftFailed : stage === "reading" ? t.reading : drafting ? t.drafting : listening ? t.listening : t.draftTitle}</p>
          {draftError ? (
            <Button type="button" variant="outline" className="h-9 px-3" onClick={onRetry}>
              {t.tryAgain}
            </Button>
          ) : (
            <p className="text-xs text-muted-foreground">{t.draftIdle}</p>
          )}
        </div>
      </section>
    );
  }

  const spoken = draft.review?.spoken_customer_name ?? null;
  const customer = bestMatch(spoken, sales.customers.filter((row) => row.is_active && !row.anonymized_at), (row) => row.customer_name);
  const lines = draft.invoice_items;
  const units = lines.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);
  const sellable = items.items.filter((row) => row.is_active);
  const allItemsKnown = lines.length > 0 && lines.every((line) => line.item_id || bestMatch(line.description, sellable, (row) => row.item_name));
  const allPriced = lines.length > 0 && lines.every((line) => Number(line.unit_price) > 0);
  const flagged = new Set([...(draft.review?.missing_fields ?? []), ...(draft.review?.ambiguous_fields ?? [])]);
  const due = draft.invoice.due_date;
  const currency = draft.invoice.currency === "KHR" ? "KHR" : "USD";
  const total = Number(draft.invoice.total_amount ?? lines.reduce((sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unit_price) || 0), 0));

  const rows: { label: string; value: string; ok: boolean; check: string }[] = [
    { label: t.customer, value: customer?.customer_name ?? spoken ?? t.notHeard, ok: Boolean(customer), check: t.checkCustomer },
    { label: t.items, value: lines.length === 0 ? t.notHeard : fill(lines.length === 1 ? t.itemsValueOne : t.itemsValue, { lines: lines.length, units }), ok: allItemsKnown, check: t.checkItems },
    { label: t.dueDate, value: due ? formatDate(`${due}T12:00:00+07:00`) : t.notHeard, ok: Boolean(due) && !flagged.has("due_date"), check: t.checkDate },
    { label: t.total, value: formatMoney(total, currency), ok: allPriced, check: t.checkPrices },
  ];

  return (
    <section aria-labelledby="voice-draft" className="flex flex-col gap-3 rounded-xl border bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 id="voice-draft" className="flex items-center gap-1.5 text-sm font-semibold text-primary">
          <SparklesIcon aria-hidden="true" className="size-4" />
          {t.draftReady}
        </h2>
        <StatusBadge tone="warning">{t.notSaved}</StatusBadge>
      </div>
      <dl className="flex flex-col gap-2.5 text-sm">
        {rows.map((row) => (
          <div key={row.label} className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-2">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="font-medium wrap-anywhere">
              {row.value}
            </dd>
            <dd>
              <StatusBadge tone={row.ok ? "success" : "warning"}>{row.ok ? t.confident : row.check}</StatusBadge>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
