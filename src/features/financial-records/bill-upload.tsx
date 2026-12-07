"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SparklesIcon } from "lucide-react";
import { Fresh } from "@/components/shared/fresh";
import { PendingButton } from "@/components/shared/pending-button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { useFocusOnArrival } from "@/lib/use-focus";
import { cn } from "@/lib/utils";
import { BillForm, valuesFromRead, type ReadMeta } from "./bill-form";
import { carryFile } from "./carried-file";
import { answers, billForm, billUpload, billsPage, labels } from "./content";
import { Dropzone, fileProblem, fileSizeText, type DropzoneFile } from "./dropzone";
import { FormSkeleton } from "./list-skeleton";
import { PageHeader } from "./page-header";
import { isDocumentType } from "./rules";
import { useLeavePrompt } from "./use-leave-prompt";
import { useViewer } from "./use-viewer";
import { draftBillFromAiAction } from "./actions";
import { billExtraction } from "./ai-drafts";

type Phase = "pick" | "reading" | "failed" | "result";

export function BillUpload() {
  const viewer = useViewer(null);
  if (!viewer.ready) {
    return (
      <div aria-busy="true" className="flex flex-col gap-6">
        <PageHeader title={billUpload.heading} />
        <FormSkeleton />
      </div>
    );
  }
  return (
    <Fresh>
      <UploadScreen />
    </Fresh>
  );
}

function UploadScreen() {
  const root = useFocusOnArrival();
  const router = useRouter();
  const viewer = useViewer(null);
  const [phase, setPhase] = useState<Phase>("pick");
  const [file, setFile] = useState<DropzoneFile | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  const [result, setResult] = useState<ReadMeta | null>(null);
  const cancelled = useRef(false);
  const realFile = useRef<File | null>(null);

  const problem = file ? fileProblem(file, isDocumentType) : null;
  const refused = problem !== null || unreadable;
  useLeavePrompt(file !== null && phase !== "result");

  const choose = (picked: File) => {
    realFile.current = picked;
    setUploadedFile(picked);
    setFile({ name: picked.name, type: picked.type, size: picked.size });
    setUnreadable(false);
    setPhase("pick");
    setResult(null);
  };

  const read = async () => {
    if (!file || problem) return;
    cancelled.current = false;
    setPhase("reading");
    if (!realFile.current) {
      setPhase("failed");
      return;
    }
    const formData = new FormData();
    formData.append("file", realFile.current);
    const draftRes = await draftBillFromAiAction(formData);
    if (cancelled.current) return;
    if (!draftRes.ok) {
      // 415: a type the AI service does not read; 422: a file it could not read
      const unreadableFile = draftRes.code === "FILE_UNREADABLE" || draftRes.code === "FILE_TYPE" || draftRes.status === 415 || draftRes.status === 422;
      setUnreadable(unreadableFile);
      setPhase(unreadableFile ? "pick" : "failed");
      return;
    }
    const extraction = billExtraction(draftRes.data, viewer.scope.locked ? (viewer.scope.branch_id ?? "") : "");
    setResult({
      file_name: file.name,
      extraction,
      duplicate: null,
      onReplace: () => {
        setResult(null);
        setFile(null);
        setUploadedFile(null);
        realFile.current = null;
        setPhase("pick");
      },
    });
    setPhase("result");
  };

  const typeItIn = () => {
    carryFile(file && !problem ? { file_name: file.name, content_type: file.type || "application/pdf", size_bytes: file.size, file: realFile.current ?? undefined } : null);
    router.push("/financial-records/bills/new");
  };

  const crumbs = [{ label: labels.financialRecords }, { label: billsPage.heading, href: "/financial-records/bills" }, { label: billForm.newBillCrumb }];

  if (phase === "result" && result) {
    return (
      <BillForm
        key={result.file_name}
        heading={billUpload.resultTitle}
        intro={billUpload.resultText}
        crumbs={crumbs}
        cancelHref="/financial-records/bills"
        initial={valuesFromRead(result.extraction, viewer.scope.locked ? viewer.scope.branch_id : null)}
        read={result}
        attachment={file && uploadedFile ? { file_name: file.name, content_type: file.type || "application/pdf", size_bytes: file.size, file: uploadedFile } : null}
      />
    );
  }

  const reading = phase === "reading";
  return (
    <div ref={root} className="flex flex-col gap-6">
      <PageHeader crumbs={crumbs} title={billUpload.heading} subtitle={billUpload.intro} />
      {refused ? (
        <Alert variant="destructive" data-tone="error" tabIndex={-1} className="border-destructive/40 bg-destructive/5 outline-none">
          <AlertTitle>{billUpload.unreadable.title}</AlertTitle>
          <AlertDescription>{billUpload.unreadable.text}</AlertDescription>
        </Alert>
      ) : null}
      {phase === "failed" ? (
        <Alert variant="destructive" data-tone="error" tabIndex={-1} className="border-destructive/40 bg-destructive/5 outline-none">
          <AlertTitle>{answers.loadFailed}</AlertTitle>
          <AlertDescription>{answers.loadFailedText}</AlertDescription>
        </Alert>
      ) : null}

      <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
        <h2 className="text-base font-semibold">{billUpload.supplierBill}</h2>
        {reading ? (
          <div data-slot="reading" aria-busy="true" className="flex flex-col gap-3 py-6 text-center wrap-anywhere">
            <p className="text-sm font-medium">{billUpload.readingTitle.replace("{file}", file?.name ?? "")}</p>
            <p className="text-sm text-muted-foreground">{billUpload.readingText}</p>
            <p className="text-sm text-muted-foreground" role="status">Waiting for the AI service to return extracted bill fields…</p>
          </div>
        ) : (
          <Dropzone
            file={file}
            invalid={refused}
            error={problem === "size" ? billUpload.tooLarge : refused ? billUpload.wrongType : null}
            accept=".jpg,.jpeg,.png,.webp"
            labels={{ drop: billUpload.dropzone, browse: billUpload.browse, replace: billUpload.replace, hint: billUpload.hint, fileSize: fileSizeText }}
            kindOf={(name) => (/\.(jpe?g|png|webp)$/i.test(name) ? "Image" : "File")}
            onFile={choose}
          />
        )}
      </section>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Link href="/financial-records/bills" className={cn(buttonVariants({ variant: "outline" }), "mr-auto h-10 px-4")} onClick={() => (cancelled.current = true)}>
          {labels.cancel}
        </Link>
        {reading ? (
          <Button
            type="button"
            variant="ghost"
            className="h-10 px-4 text-primary"
            onClick={() => {
              cancelled.current = true;
              setPhase("pick");
            }}
          >
            {billUpload.cancelRead}
          </Button>
        ) : null}
        <Button type="button" variant="ghost" className="h-10 px-4 text-primary" onClick={typeItIn}>
          {billUpload.typeItIn}
        </Button>
        {phase === "failed" ? (
          <Button type="button" variant="outline" className="h-10 px-4" onClick={read}>
            {labels.tryAgain}
          </Button>
        ) : null}
        <PendingButton type="button" compact pending={false} disabled={file === null || refused || reading || phase === "failed"} onClick={read}>
          <SparklesIcon aria-hidden="true" />
          {reading ? billUpload.reading : billUpload.read}
        </PendingButton>
      </div>
    </div>
  );
}

