"use client";

import Link from "next/link";
import { CheckCircle2Icon, ClockIcon, Loader2Icon, QrCodeIcon, TriangleAlertIcon, XCircleIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { Money } from "@/components/shared/money";
import { PendingButton } from "@/components/shared/pending-button";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/format";
import { KHQR_CODES, type KhqrPayment, type KhqrPaymentStatus } from "@/lib/types/khqr";
import { cn } from "@/lib/utils";
import { labels, pay as copy, payErrors } from "./content";
import { KhqrCard } from "./khqr-card";
import { isOpen, useKhqrPayment, type Failure } from "./use-khqr-payment";

export type PayState = { key: number; opener: HTMLElement | null } | null;

const TONE: Record<KhqrPaymentStatus, StatusTone> = { PENDING: "info", UNCONFIRMED: "warning", PAID: "success", EXPIRED: "neutral", CANCELLED: "neutral", FAILED: "danger" };

const includes = (codes: readonly string[], code: string) => codes.includes(code);

/** The words for a refusal: the cases a person can act on have their own text, anything else shows the service's message */
function failureText(failure: Failure, isOwner: boolean): string {
  if (includes(KHQR_CODES.notConnected, failure.code) || (failure.status === 409 && !includes(KHQR_CODES.notPayable, failure.code))) return isOwner ? payErrors.notConnectedOwner : payErrors.notConnectedManager;
  if (includes(KHQR_CODES.notPayable, failure.code)) return payErrors.notPayable;
  if (failure.status === 403 || includes(KHQR_CODES.forbidden, failure.code)) return payErrors.forbidden;
  if (includes(KHQR_CODES.unreachable, failure.code)) return payErrors.unreachable;
  return failure.message || payErrors.unreachable;
}

const notConnected = (failure: Failure) => includes(KHQR_CODES.notConnected, failure.code) || (failure.status === 409 && !includes(KHQR_CODES.notPayable, failure.code));

/** Pay an invoice by KHQR: the dialog makes the code, shows it with a countdown, and follows the payment until it arrives */
export function PayDialog({ invoice_id, state, isOwner, onClose, onPaid }: { invoice_id: string; state: PayState; isOwner: boolean; onClose: () => void; onPaid: () => void }) {
  // Stays mounted with what it last showed, so base-ui can return focus as it closes
  const [last, setLast] = useState(state);
  if (state && state !== last) setLast(state);
  const shown = state ?? last;
  if (!shown) return null;
  return state ? <Body key={shown.key} shown={shown} invoice_id={invoice_id} isOwner={isOwner} onClose={onClose} onPaid={onPaid} /> : null;
}

function Body({ shown, invoice_id, isOwner, onClose: closeDialog, onPaid }: { shown: NonNullable<PayState>; invoice_id: string; isOwner: boolean; onClose: () => void; onPaid: () => void }) {
  // The dialog unmounts as it closes (the payment is no longer followed), so focus goes back to its opener here
  const onClose = () => {
    closeDialog();
    const opener = shown.opener;
    requestAnimationFrame(() => {
      if (opener && opener.isConnected) opener.focus();
    });
  };
  const { view, payment, busy, problem, refresh, regenerate, cancel, switchToWebill } = useKhqrPayment({ invoice_id, onPaid });
  const [confirmingSwitch, setConfirmingSwitch] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const status = payment?.status ?? null;

  // A change that ends the wait moves focus to what it says, so a screen reader hears it
  useEffect(() => {
    if (status === "PAID" || status === "EXPIRED" || status === "CANCELLED" || status === "FAILED") root.current?.querySelector<HTMLElement>("[data-slot=pay-result]")?.focus();
  }, [status]);

  const channel = payment ? copy.channel[payment.channel] : null;
  const description = view.kind === "ready" && payment && isOpen(payment) ? copy.descriptionPending : undefined;

  return (
    <AppDialog
      open
      onOpenChange={(next) => !next && onClose()}
      closeLabel={labels.close}
      icon={<QrCodeIcon />}
      title={copy.title}
      description={description}
      className="sm:max-w-md"
      finalFocus={() => {
        const opener = shown.opener;
        return opener && opener.isConnected && opener.offsetParent !== null ? opener : true;
      }}
      footer={<Footer view={view} payment={payment} busy={busy} confirmingSwitch={confirmingSwitch} setConfirmingSwitch={setConfirmingSwitch} onClose={onClose} onCancel={cancel} onSwitch={() => {
        setConfirmingSwitch(false);
        switchToWebill();
      }} onRegenerate={regenerate} />}
    >
      <div ref={root} className="flex flex-col gap-4" data-slot="pay-dialog">
        <p role="status" aria-live="polite" className="sr-only">
          {status ? copy.statusAnnounce[status] : view.kind === "creating" ? copy.creating : ""}
        </p>
        {view.kind === "creating" ? <Creating /> : null}
        {view.kind === "error" ? <Refused failure={view.failure} isOwner={isOwner} onRetry={regenerate} /> : null}
        {payment ? (
          <>
            <Summary payment={payment} channel={channel} />
            {problem ? (
              <p role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm">
                <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
                {problem}
              </p>
            ) : null}
            {confirmingSwitch ? <SwitchConfirm /> : <Stage payment={payment} refresh={refresh} />}
          </>
        ) : null}
      </div>
    </AppDialog>
  );
}

function Creating() {
  return (
    <div aria-busy="true" className="flex flex-col items-center gap-4 py-2">
      <Skeleton className="h-5 w-40" />
      <Skeleton className="size-52 rounded-xl sm:size-60" />
      <Skeleton className="h-5 w-32" />
      <p className="text-sm text-muted-foreground">{copy.creating}</p>
    </div>
  );
}

function Refused({ failure, isOwner, onRetry }: { failure: Failure; isOwner: boolean; onRetry: () => void }) {
  const retryable = !notConnected(failure) && !includes(KHQR_CODES.notPayable, failure.code) && failure.status !== 403;
  return (
    <div data-slot="pay-error" className="flex flex-col items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm">
      <p role="alert" className="flex items-start gap-2 font-medium">
        <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
        {failureText(failure, isOwner)}
      </p>
      {notConnected(failure) && isOwner ? (
        <Link href="/settings/integrations/bakong" className={cn(buttonVariants({ variant: "outline" }), "h-10 px-4")}>
          {payErrors.connectLink}
        </Link>
      ) : null}
      {retryable ? (
        <Button type="button" variant="outline" className="h-10 px-4" onClick={onRetry}>
          {copy.tryAgain}
        </Button>
      ) : null}
    </div>
  );
}

function Summary({ payment, channel }: { payment: KhqrPayment; channel: string | null }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <dl className="flex min-w-0 flex-col gap-0.5">
        <dt className="text-sm text-muted-foreground">{copy.amount}</dt>
        <dd className="text-2xl font-semibold">
          <Money amount={payment.amount} currency={payment.currency} />
        </dd>
        {payment.merchant_name ? (
          <dd className="text-sm text-muted-foreground">
            {copy.merchant} <span className="font-medium text-foreground">{payment.merchant_name}</span>
          </dd>
        ) : null}
      </dl>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        {channel ? (
          <span data-slot="channel-badge" className="inline-flex min-h-6 items-center rounded-md border px-2 text-xs font-medium">
            {channel}
          </span>
        ) : null}
        <StatusBadge tone={TONE[payment.status]}>{copy.status[payment.status]}</StatusBadge>
      </div>
    </div>
  );
}

function Stage({ payment, refresh }: { payment: KhqrPayment; refresh: () => Promise<void> }) {
  if (payment.status === "PAID") return <Paid payment={payment} />;
  if (payment.status === "EXPIRED") return <Ended icon="expired" title={copy.expiredTitle} text={copy.expiredNote} />;
  if (payment.status === "CANCELLED") return <Ended icon="cancelled" title={copy.cancelledTitle} text={copy.cancelledNote} />;
  if (payment.status === "FAILED") return <Ended icon="cancelled" title={copy.failedTitle} text={payment.message || copy.failedNote} />;
  const unconfirmed = payment.status === "UNCONFIRMED";
  return (
    <div className="flex flex-col items-center gap-3" data-slot="pay-waiting">
      {payment.qr_svg ? (
        <KhqrCard payment={payment} />
      ) : (
        <p className="rounded-lg border bg-muted/40 p-4 text-sm text-muted-foreground">{copy.noQr}</p>
      )}
      {payment.expires_at ? <Countdown expiresAt={payment.expires_at} onElapsed={refresh} /> : null}
      {unconfirmed ? (
        <div className="flex w-full items-start gap-2 rounded-lg border border-chart-3/40 bg-chart-3/10 px-3 py-2.5 text-sm">
          <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-chart-3" />
          <div className="flex flex-col gap-0.5">
            <p className="font-medium">{copy.unconfirmed}</p>
            <p className="text-muted-foreground">{payment.message || copy.unconfirmedNote}</p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-0.5 text-center">
          <p className="inline-flex items-center gap-2 text-sm font-medium">
            <Loader2Icon aria-hidden="true" className="size-4 motion-safe:animate-spin text-primary" />
            {copy.waiting}
          </p>
          <p className="text-sm text-muted-foreground">{copy.waitingNote}</p>
        </div>
      )}
    </div>
  );
}

/** Time left on the code, to the second; when it reaches zero the service is asked once, and it says whether the code expired */
function Countdown({ expiresAt, onElapsed }: { expiresAt: string; onElapsed: () => Promise<void> }) {
  const end = new Date(expiresAt).getTime();
  const [now, setNow] = useState(() => Date.now());
  const asked = useRef(false);
  const left = Math.max(0, end - now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (left === 0 && !asked.current) {
      asked.current = true;
      void onElapsed();
    }
  }, [left, onElapsed]);
  const minutes = Math.floor(left / 60000);
  const seconds = Math.floor((left % 60000) / 1000);
  return (
    <p data-slot="countdown" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
      <ClockIcon aria-hidden="true" className="size-4" />
      {copy.expiresIn}{" "}
      <span className="font-numeric font-medium tabular-nums text-foreground">{left === 0 ? copy.expired : `${minutes}:${String(seconds).padStart(2, "0")}`}</span>
    </p>
  );
}

function Paid({ payment }: { payment: KhqrPayment }) {
  return (
    <div data-slot="pay-paid" className="flex flex-col items-center gap-4 py-2 text-center">
      <CheckCircle2Icon aria-hidden="true" className="size-14 text-success" />
      <div className="flex flex-col gap-1">
        <h3 data-slot="pay-result" tabIndex={-1} className="text-lg font-semibold outline-none">
          {copy.paidTitle}
        </h3>
        <p className="text-sm text-muted-foreground">{copy.paidNote}</p>
      </div>
      <dl className="grid w-full gap-2 rounded-lg bg-success/10 p-4 text-left text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">{copy.paidAmount}</dt>
          <dd className="font-medium">
            <Money amount={payment.amount} currency={payment.currency} />
          </dd>
        </div>
        {payment.paid_at ? (
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{copy.paidAt}</dt>
            <dd className="font-medium">{formatDateTime(payment.paid_at)}</dd>
          </div>
        ) : null}
        {payment.bank_reference ? (
          <div className="flex justify-between gap-3">
            <dt className="shrink-0 text-muted-foreground">{copy.reference}</dt>
            <dd className="min-w-0 text-right font-numeric font-medium break-all">{payment.bank_reference}</dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}

function Ended({ icon, title, text }: { icon: "expired" | "cancelled"; title: string; text: string }) {
  const Icon = icon === "expired" ? ClockIcon : XCircleIcon;
  return (
    <div data-slot="pay-ended" className="flex flex-col items-center gap-3 py-4 text-center">
      <Icon aria-hidden="true" className="size-12 text-muted-foreground" />
      <div className="flex flex-col gap-1">
        <h3 data-slot="pay-result" tabIndex={-1} className="text-base font-semibold outline-none">
          {title}
        </h3>
        <p className="text-sm text-muted-foreground">{text}</p>
      </div>
    </div>
  );
}

function SwitchConfirm() {
  return (
    <div data-slot="pay-switch" className="flex flex-col gap-1 rounded-lg border border-chart-3/40 bg-chart-3/10 p-4 text-sm">
      <p className="font-medium">{copy.useWebillTitle}</p>
      <p className="text-muted-foreground">{copy.useWebillText}</p>
    </div>
  );
}

function Footer({
  view,
  payment,
  busy,
  confirmingSwitch,
  setConfirmingSwitch,
  onClose,
  onCancel,
  onSwitch,
  onRegenerate,
}: {
  view: ReturnType<typeof useKhqrPayment>["view"];
  payment: KhqrPayment | null;
  busy: "cancel" | "switch" | null;
  confirmingSwitch: boolean;
  setConfirmingSwitch: (next: boolean) => void;
  onClose: () => void;
  onCancel: () => void;
  onSwitch: () => void;
  onRegenerate: () => void;
}) {
  if (view.kind !== "ready" || !payment) {
    return (
      <Button type="button" variant="outline" className="h-10 px-4" onClick={onClose}>
        {labels.close}
      </Button>
    );
  }
  if (payment.status === "PAID") {
    return (
      <Button type="button" className="h-10 px-4" onClick={onClose}>
        {copy.done}
      </Button>
    );
  }
  if (payment.status === "FAILED") {
    return (
      <Button type="button" variant="outline" className="h-10 px-4" onClick={onClose}>
        {labels.close}
      </Button>
    );
  }
  if (payment.status === "EXPIRED" || payment.status === "CANCELLED") {
    return (
      <>
        <Button type="button" variant="outline" className="h-10 px-4" onClick={onClose}>
          {labels.close}
        </Button>
        <Button type="button" className="h-10 px-4" onClick={onRegenerate}>
          {copy.newCode}
        </Button>
      </>
    );
  }
  if (confirmingSwitch) {
    return (
      <>
        <Button type="button" variant="outline" className="h-10 px-4" onClick={() => setConfirmingSwitch(false)}>
          {copy.keepWaiting}
        </Button>
        <PendingButton type="button" compact onClick={onSwitch}>
          {copy.useWebillConfirm}
        </PendingButton>
      </>
    );
  }
  return (
    <>
      <PendingButton type="button" compact variant="outline" pending={busy === "cancel"} pendingLabel={copy.cancelling} disabled={busy !== null} onClick={onCancel}>
        {copy.cancel}
      </PendingButton>
      {payment.status === "UNCONFIRMED" && payment.can_use_webill ? (
        <PendingButton type="button" compact pending={busy === "switch"} pendingLabel={copy.switching} disabled={busy !== null} onClick={() => setConfirmingSwitch(true)}>
          {copy.useWebill}
        </PendingButton>
      ) : null}
    </>
  );
}
