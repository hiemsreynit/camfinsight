"use client";

import { useEffect, useRef, useState } from "react";
import { ExternalLinkIcon, Maximize2Icon, Minimize2Icon, RotateCwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { billUpload, fill } from "./content";
import { getAttachmentUrlAction } from "./actions";

/**
 * The original file next to a form. A bill's file is read by its attachment key; a receipt's by `loadUrl` (its own
 * `/document` link, valid 15 minutes); a file picked but not saved yet is shown from `localFile`. `onReplace` is left out where the file can't be replaced.
 */
export function DocumentViewer({ file_name, attachmentKey, localFile, loadUrl, pages = 1, lines, onReplace }: { file_name: string; attachmentKey?: string | null; localFile?: File | null; loadUrl?: () => Promise<string | null>; pages?: number; lines: string[]; onReplace?: () => void }) {
  const [turns, setTurns] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [urlError, setUrlError] = useState(false);

  // Picked in this browser and not uploaded yet: there is no stored attachment to ask for, so show the file itself
  const [localUrl, setLocalUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!localFile) return;
    const objectUrl = URL.createObjectURL(localFile);
    const frame = requestAnimationFrame(() => setLocalUrl(objectUrl));
    return () => {
      cancelAnimationFrame(frame);
      URL.revokeObjectURL(objectUrl);
      setLocalUrl(null);
    };
  }, [localFile]);

  const latestLoad = useRef(loadUrl);
  useEffect(() => {
    latestLoad.current = loadUrl;
  });

  useEffect(() => {
    let active = true;
    if (latestLoad.current) {
      void latestLoad.current().then((url) => {
        if (!active) return;
        if (url) setFileUrl(url);
        else setUrlError(true);
      }).catch(() => {
        if (active) setUrlError(true);
      });
    } else if (attachmentKey) {
      void getAttachmentUrlAction({ key: attachmentKey }).then((res) => {
        if (!active) return;
        if (res.ok && res.data.url) {
          setFileUrl(res.data.url);
        } else {
          setUrlError(true);
        }
      }).catch(() => {
        if (active) setUrlError(true);
      });
    }
    return () => {
      active = false;
    };
  }, [attachmentKey, file_name]);

  const shownUrl = localFile ? localUrl : fileUrl;
  const isImage = file_name.match(/\.(jpg|jpeg|png|webp|gif)$/i);
  const isPdf = file_name.match(/\.pdf$/i);

  return (
    <section data-slot="document-viewer" className="flex flex-col gap-3 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-col">
          <h2 className="text-base font-semibold">{billUpload.original}</h2>
          <span className="text-xs text-muted-foreground wrap-anywhere">{`${file_name} · ${fill("{n} page", { n: pages })}`}</span>
        </div>
        <div className="flex items-center gap-1">
          {shownUrl ? (
            <a
              href={shownUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex size-10 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              title="Open original file"
            >
              <ExternalLinkIcon className="size-4" />
            </a>
          ) : null}
          <Button type="button" variant="ghost" size="icon" className="size-10" aria-label={billUpload.rotate} onClick={() => setTurns((now) => (now + 1) % 4)}>
            <RotateCwIcon aria-hidden="true" />
          </Button>
          <Button type="button" variant="ghost" size="icon" className="size-10" aria-label={billUpload.expand} aria-pressed={expanded} onClick={() => setExpanded((now) => !now)}>
            {expanded ? <Minimize2Icon aria-hidden="true" /> : <Maximize2Icon aria-hidden="true" />}
          </Button>
          {onReplace ? (
            <Button type="button" variant="ghost" className="h-10 px-3 text-primary" onClick={onReplace}>
              {billUpload.replace}
            </Button>
          ) : null}
        </div>
      </div>
      {urlError ? <p role="status" className="text-sm text-muted-foreground">The original attachment could not be loaded.</p> : null}
      <div className={cn("overflow-hidden rounded-lg border bg-muted/40 p-4", expanded ? "h-[32rem]" : "h-72")}>
        {shownUrl && isImage ? (
          <div data-turns={turns} style={{ transform: `rotate(${turns * 90}deg)` }} className="flex h-full w-full items-center justify-center transition-transform motion-reduce:transition-none">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={shownUrl} alt={file_name} className="max-h-full max-w-full object-contain shadow-sm" />
          </div>
        ) : shownUrl && isPdf ? (
          <iframe src={shownUrl} title={file_name} className="h-full w-full border-0 rounded" />
        ) : (
          <div data-turns={turns} style={{ transform: `rotate(${turns * 90}deg)` }} className="mx-auto flex max-w-sm flex-col gap-1 rounded bg-background p-4 font-mono text-xs text-muted-foreground shadow-sm transition-transform motion-reduce:transition-none">
            {lines.map((line, index) => (
              <span key={index} className="wrap-anywhere">
                {line}
              </span>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
