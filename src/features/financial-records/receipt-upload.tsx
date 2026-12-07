"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SparklesIcon } from "lucide-react";
import { Fresh } from "@/components/shared/fresh";
import { PendingButton } from "@/components/shared/pending-button";
import { notify } from "@/components/shared/toaster";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { readSelection } from "@/lib/branch-selection";
import { readProblems } from "@/lib/api/receipt-normalizers";
import { useFocusAfterRender } from "@/lib/use-focus";
import { cn } from "@/lib/utils";
import { uploadReceiptAction } from "./actions";
import { fill, labels, receiptMessages, receiptUpload, receiptsPage } from "./content";
import { Dropzone, fileSizeText, type DropzoneFile } from "./dropzone";
import { FormSkeleton } from "./list-skeleton";
import { PageHeader } from "./page-header";
import { problemMessage } from "./receipt-values";
import { fileKind, type FileKind } from "./file-signature";
import { RECEIPT_ACCEPT, isReadableByAi, receiptFileProblem } from "./rules";
import { useLeavePrompt } from "./use-leave-prompt";
import { useViewer } from "./use-viewer";

// /financial-records/receipts/upload: one JPG, PNG, WebP or PDF up to 10 MB. The client check shows what the server
// would say (a type it can't read, a file over 10 MB); the server's own refusals (the type, the size, a field problem,
// a branch, a file that couldn't be stored) show with a retry. An image goes to AI, a PDF is saved as it is; either way
// one request saves the file with whatever was read, and the new receipt opens for review. No confidence is shown: its
// scale is not confirmed.
type Phase = "pick" | "saving" | "failed";
type Failure = { title: string; text: string; lines: string[] };

/** What the picked file is, by its bytes: read once when it is picked */
type Checked = { kind: FileKind | null; problem: Awaited<ReturnType<typeof receiptFileProblem>> };

const kindLabel = (kind: FileKind | null) => (kind === "pdf" ? receiptUpload.kindPdf : kind ? receiptUpload.kindImage : receiptUpload.kindFile);

export function ReceiptUpload() {
  const viewer = useViewer(null);
  if (!viewer.ready) {
    return (
      <div aria-busy="true" className="flex flex-col gap-6">
        <PageHeader title={receiptUpload.heading} />
        <FormSkeleton />
      </div>
    );
  }
  return (
    <Fresh>
      <Screen owner={!viewer.scope.locked} />
    </Fresh>
  );
}

function Screen({ owner }: { owner: boolean }) {
  const { root, focusNext } = useFocusAfterRender();
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("pick");
  const [file, setFile] = useState<File | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const summary: DropzoneFile | null = file ? { name: file.name, type: file.type, size: file.size } : null;
  // The check reads the file's first bytes (not its name or declared type); until it is back the file can't be saved
  const [checked, setChecked] = useState<{ file: File; result: Checked } | null>(null);
  const result = file !== null && checked?.file === file ? checked.result : null;
  const problem = result?.problem ?? null;
  const refusal = problem === "TYPE" ? receiptMessages.unsupportedType : problem === "TOO_LARGE" ? receiptMessages.fileTooLarge : problem === "NAME_TOO_LONG" ? problemMessage({ field: "file_name", problem: "TOO_LONG" }) : null;
  const saving = phase === "saving";
  const image = isReadableByAi(result?.kind ?? null);
  useLeavePrompt(file !== null && !saving);

  const save = async () => {
    if (!file || result === null || problem || saving) return;
    setPhase("saving");
    setFailure(null);
    const form = new FormData();
    form.append("file", file);
    // The Owner's picked branch; a Manager's own branch is the server's to use
    const branch = owner ? readSelection().branch_id : null;
    if (branch) form.append("branch_id", branch);
    try {
      const result = await uploadReceiptAction(form);
      if (result.ok) {
        notify({ title: result.message ?? receiptMessages.saved });
        router.push(`/financial-records/receipts/${result.data.receipt_id}`);
        return;
      }
      const lines = readProblems(result.data).map((item) => problemMessage(item));
      setFailure({ title: receiptUpload.failedTitle, text: result.message || receiptMessages.fileSaveFailed, lines: lines.length > 1 ? lines : [] });
    } catch {
      setFailure({ title: receiptUpload.failedTitle, text: receiptMessages.fileSaveFailed, lines: [] });
    }
    setPhase("failed");
    focusNext('[data-slot="alert"]');
  };

  const crumbs = [{ label: labels.financialRecords }, { label: receiptsPage.heading, href: "/financial-records/receipts" }, { label: receiptUpload.newCrumb }];
  return (
    <div ref={root} className="flex flex-col gap-6">
      <PageHeader crumbs={crumbs} title={receiptUpload.heading} subtitle={receiptUpload.intro} />
      {failure ? (
        <Alert variant="destructive" data-tone="error" tabIndex={-1} className="border-destructive/40 bg-destructive/5 outline-none">
          <AlertTitle>{failure.title}</AlertTitle>
          <AlertDescription>
            <p>{failure.text}</p>
            {failure.lines.length > 0 ? (
              <ul className="mt-1 list-disc pl-5">
                {failure.lines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}
      <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
        <h2 className="text-base font-semibold">{receiptUpload.card}</h2>
        {saving ? (
          <div data-slot="reading" role="status" aria-busy="true" className="flex flex-col gap-3 py-6 text-center wrap-anywhere">
            <p className="text-sm font-medium">{fill(image ? receiptUpload.readingTitle : receiptUpload.savingTitle, { file: file?.name ?? "" })}</p>
            <p className="text-sm text-muted-foreground">{image ? receiptUpload.readingText : receiptUpload.savingText}</p>
            <div className="mx-auto h-2 w-full max-w-sm overflow-hidden rounded-full bg-muted">
              <div className="h-full w-1/3 animate-pulse rounded-full bg-primary motion-reduce:animate-none" />
            </div>
          </div>
        ) : (
          <Dropzone
            file={summary}
            invalid={problem !== null}
            error={refusal}
            accept={RECEIPT_ACCEPT}
            labels={{ drop: receiptUpload.dropzone, browse: receiptUpload.browse, replace: receiptUpload.replace, hint: receiptUpload.hint, fileSize: fileSizeText }}
            kindOf={() => kindLabel(result?.kind ?? null)}
            onFile={(picked) => {
              setFile(picked);
              setFailure(null);
              setPhase("pick");
              void Promise.all([fileKind(picked), receiptFileProblem(picked)]).then(([kind, found]) => setChecked({ file: picked, result: { kind, problem: found } }));
            }}
          />
        )}
      </section>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Link href="/financial-records/receipts" aria-disabled={saving || undefined} tabIndex={saving ? -1 : undefined} className={cn(buttonVariants({ variant: "outline" }), "mr-auto h-10 px-4", saving && "pointer-events-none opacity-50")}>
          {labels.cancel}
        </Link>
        <Link href="/financial-records/receipts/new" aria-disabled={saving || undefined} tabIndex={saving ? -1 : undefined} className={cn(buttonVariants({ variant: "ghost" }), "h-10 px-4 text-primary", saving && "pointer-events-none opacity-50")}>
          {receiptUpload.typeItIn}
        </Link>
        <PendingButton type="button" compact pending={saving} pendingLabel={image ? receiptUpload.reading : receiptUpload.saving} disabled={file === null || result === null || problem !== null} onClick={() => void save()}>
          <SparklesIcon aria-hidden="true" />
          {phase === "failed" ? labels.tryAgain : receiptUpload.save}
        </PendingButton>
      </div>
    </div>
  );
}
