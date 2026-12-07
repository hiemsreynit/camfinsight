"use client";

import { CircleAlertIcon, ImagePlusIcon } from "lucide-react";
import Image from "next/image";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { checkLogo, type LogoCheck } from "@/lib/logo-check";

export type Logo = { name: string; url: string; file?: File };

export type LogoRefusal = Exclude<LogoCheck, "empty" | "ok">;

export type LogoTexts = { upload: string; replace: string; remove: string; hint: string; preview: string };

export function LogoPicker({
  logo,
  error,
  disabled,
  texts,
  onChange,
  onError,
}: {
  logo: Logo | null;
  error?: string;
  disabled?: boolean;
  texts: LogoTexts;
  onChange: (logo: Logo | null) => void;
  onError: (refusal: LogoRefusal | undefined) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  async function pick(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const result = await checkLogo(file);
    if (result === "empty") {
      release();
      onChange(null);
      onError(undefined);
    } else if (result === "ok") {
      release();
      onChange({ name: file.name, url: URL.createObjectURL(file), file });
      onError(undefined);
    } else {
      onError(result);
    }
  }

  function release() {
    if (logo) URL.revokeObjectURL(logo.url);
  }

  function remove() {
    release();
    onChange(null);
    onError(undefined);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-4">
        <span
          aria-hidden="true"
          className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl border border-dashed bg-muted/40 text-muted-foreground"
        >
          {logo ? (
            <Image src={logo.url} alt={texts.preview} width={64} height={64} className="size-full object-cover" unoptimized />
          ) : (
            <ImagePlusIcon className="size-6 stroke-1" />
          )}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {logo ? (
            <>
              <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => input.current?.click()}>
                {texts.replace}
              </Button>
              <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={remove}>
                {texts.remove}
              </Button>
            </>
          ) : (
            <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => input.current?.click()}>
              {texts.upload}
            </Button>
          )}
          <span className="text-xs text-muted-foreground">{texts.hint}</span>
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={pick}
      />
      {error ? (
        <p role="alert" className="flex items-center gap-1.5 text-xs text-destructive">
          <CircleAlertIcon aria-hidden="true" className="size-3.5 shrink-0" />
          {error}
        </p>
      ) : null}
    </div>
  );
}
