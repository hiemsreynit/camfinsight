"use client";

import { SendIcon } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { StatusBadge } from "@/components/shared/status-badge";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import type { TelegramLinkCode } from "@/lib/api/auth";
import { fill } from "@/lib/fill";
import {
  createTelegramLinkCodeAction,
  getTelegramStatusAction,
  unlinkTelegramAction,
} from "@/lib/session/actions";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { authMessages, labels, telegram, toasts } from "./content";
import { FormNotice } from "./form-notice";

function formatExpiryTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
}

export function TelegramCard({ onChange }: { onChange?: (linked: boolean) => void } = {}) {
  const [connected, setConnectedState] = useState(false);
  const report = useRef(onChange);
  useEffect(() => {
    report.current = onChange;
  });
  const setConnected = useCallback((linked: boolean) => {
    setConnectedState(linked);
    report.current?.(linked);
  }, []);
  const [pending, setPending] = useState(false);
  const [linkData, setLinkData] = useState<TelegramLinkCode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useTransientDialog<{ opener: HTMLElement | null } | null>(null);

  useEffect(() => {
    let active = true;
    void getTelegramStatusAction().then((res) => {
      if (active && res.ok) {
        setConnected(Boolean(res.data?.linked));
      }
    });
    return () => {
      active = false;
    };
  }, [setConnected]);

  useEffect(() => {
    if (!dialog || !linkData) return;
    const timer = setInterval(async () => {
      const res = await getTelegramStatusAction();
      if (res.ok && res.data?.linked) {
        setConnected(true);
        setDialog(null);
        setLinkData(null);
        notify({ title: toasts.telegramConnected });
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [dialog, linkData, setDialog, setConnected]);

  async function openLinkDialog(opener: HTMLElement) {
    setPending(true);
    setError(null);
    try {
      const res = await createTelegramLinkCodeAction();
      if (!res.ok) {
        setError(authMessages.INTERNAL_ERROR);
        return;
      }
      setLinkData(res.data);
      setDialog({ opener });
    } finally {
      setPending(false);
    }
  }

  async function done() {
    setPending(true);
    setError(null);
    try {
      const res = await getTelegramStatusAction();
      if (res.ok && res.data?.linked) {
        setConnected(true);
        setDialog(null);
        setLinkData(null);
        notify({ title: toasts.telegramConnected });
      } else {
        setDialog(null);
        setLinkData(null);
      }
    } finally {
      setPending(false);
    }
  }

  async function unlink() {
    setPending(true);
    setError(null);
    try {
      const res = await unlinkTelegramAction();
      if (res.ok) {
        setConnected(false);
        notify({ title: toasts.telegramUnlinked });
      } else {
        setError(authMessages.INTERNAL_ERROR);
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <section data-block="telegram" className="flex flex-col gap-3 p-5">
      <div className="flex flex-wrap items-center gap-4">
        <Image src="/landing/integrations/telegram.svg" alt="" width={40} height={40} unoptimized className="size-10 shrink-0" />
        <div className="flex min-w-0 flex-1 basis-24 flex-col">
          <h3 className="text-base font-semibold">{telegram.title}</h3>
        </div>
        <div className="flex items-center gap-3 max-sm:w-full max-sm:justify-between">
          <StatusBadge tone={connected ? "success" : "neutral"}>{connected ? telegram.connected : telegram.notConnected}</StatusBadge>
          {connected ? (
            <PendingButton type="button" compact variant="outline" pending={pending} onClick={() => void unlink()}>
              {telegram.unlink}
            </PendingButton>
          ) : (
            <PendingButton
              type="button"
              compact
              variant="outline"
              pending={pending && dialog === null}
              onClick={(event) => void openLinkDialog(event.currentTarget)}
            >
              {telegram.link}
            </PendingButton>
          )}
        </div>
      </div>
      {error ? <FormNotice tone="error">{error}</FormNotice> : null}
      <AppDialog
        icon={<SendIcon />}
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDialog(null);
            setLinkData(null);
          }
        }}
        pending={pending}
        closeLabel={labels.close}
        finalFocus={() => (dialog?.opener?.isConnected ? dialog.opener : true)}
        title={telegram.dialogTitle}
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              className="h-10 px-4"
              disabled={pending}
              onClick={() => {
                setDialog(null);
                setLinkData(null);
              }}
            >
              {telegram.cancel}
            </Button>
            <PendingButton type="button" compact pending={pending} onClick={() => void done()}>
              {telegram.done}
            </PendingButton>
          </>
        }
      >
        <div className="flex flex-col gap-3 text-sm">
          <p>
            {telegram.step1}{" "}
            {linkData?.bot_url ? (
              <a
                href={linkData.bot_url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary underline underline-offset-4"
              >
                ({linkData.bot_url})
              </a>
            ) : null}
          </p>
          <p className="font-mono font-medium">{fill(telegram.step2, { code: linkData?.code ?? "" })}</p>
          <p className="text-muted-foreground">
            {fill(telegram.note, { time: linkData ? formatExpiryTime(linkData.expires_at) : "" })}
          </p>
        </div>
      </AppDialog>
    </section>
  );
}
