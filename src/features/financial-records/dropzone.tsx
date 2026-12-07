"use client";

import { useRef, useState } from "react";
import { FileIcon, UploadCloudIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MAX_FILE_BYTES } from "./rules";

export type DropzoneFile = { name: string; type: string; size: number };
export type DropzoneLabels = { drop: string; browse: string; replace: string; hint: string; fileSize: (size: number) => string };

export const fileSizeText = (size: number) => (size >= 1024 * 1024 ? `${(size / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1024))} KB`);

/** Whether a file's name has an accepted extension and its size is within 10 MB */
export function fileProblem(file: DropzoneFile, accepts: (name: string) => boolean): "type" | "size" | null {
  if (!accepts(file.name)) return "type";
  return file.size > MAX_FILE_BYTES ? "size" : null;
}

export function Dropzone({
  file,
  invalid,
  error,
  disabled = false,
  accept,
  labels,
  onFile,
  kindOf,
}: {
  file: DropzoneFile | null;
  invalid: boolean;
  /** The message under the zone when the file was refused */
  error?: string | null;
  disabled?: boolean;
  /** The `accept` attribute of the input: ".jpg,.png,.pdf" */
  accept: string;
  labels: DropzoneLabels;
  onFile: (file: File) => void;
  /** "Excel file", "PDF file": the line under the name */
  kindOf: (name: string) => string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const pick = (list: FileList | null) => {
    const first = list?.item(0);
    if (first) onFile(first);
  };
  return (
    <div className="flex flex-col gap-2">
      <div
        data-slot="dropzone"
        data-invalid={invalid || undefined}
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          if (!disabled) pick(event.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-10 text-center",
          invalid ? "border-destructive bg-destructive/5" : over ? "border-primary bg-accent" : "border-border bg-muted/30",
        )}
      >
        {file ? (
          <div className="flex flex-wrap items-center justify-center gap-3 wrap-anywhere">
            <FileIcon aria-hidden="true" className={cn("size-8", invalid ? "text-destructive" : "text-primary")} />
            <div className="flex flex-col items-start text-left">
              <span data-slot="file-name" className="text-sm font-medium">
                {file.name}
              </span>
              <span className={cn("text-xs", invalid ? "text-destructive" : "text-muted-foreground")}>{`${kindOf(file.name)} · ${labels.fileSize(file.size)}`}</span>
            </div>
            <Button type="button" variant="ghost" className="h-10 px-3 text-primary" disabled={disabled} onClick={() => input.current?.click()}>
              {labels.replace}
            </Button>
          </div>
        ) : (
          <>
            <UploadCloudIcon aria-hidden="true" className="size-8 text-muted-foreground" />
            <p className="text-sm">
              {labels.drop.replace(labels.browse, "")}
              <button type="button" disabled={disabled} className="text-primary underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50" onClick={() => input.current?.click()}>
                {labels.browse}
              </button>
            </p>
            <p className="text-xs text-muted-foreground">{labels.hint}</p>
          </>
        )}
        <input ref={input} type="file" accept={accept} className="sr-only" tabIndex={-1} aria-label={labels.browse} disabled={disabled} onChange={(event) => pick(event.target.files)} />
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
