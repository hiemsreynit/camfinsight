"use client";

import Image from "next/image";
import { DownloadIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import type { KhqrPayment } from "@/lib/types/khqr";
import { cn } from "@/lib/utils";
import { fill, pay as copy } from "./content";
import { khqrCardPng, khqrCardSvg } from "./card-svg";

/**
 * The KHQR card the payer scans: a red KHQR band, the shop and the sum (or "Scan. Pay. Done." for a code that takes any amount), and the code
 * with a mark in the middle. Shown as an image, never inserted as markup, on white whatever the theme.
 */
export function KhqrCard({ payment, dimmed = false, className }: { payment: KhqrPayment; dimmed?: boolean; className?: string }) {
  const svg = useMemo(
    () =>
      payment.qr_svg
        ? khqrCardSvg({ qrSvg: payment.qr_svg, anyAmount: Boolean(payment.any_amount), merchantName: payment.merchant_name, amount: payment.amount, currency: payment.currency, caption: copy.cardCaption })
        : null,
    [payment.qr_svg, payment.any_amount, payment.merchant_name, payment.amount, payment.currency],
  );
  const [failed, setFailed] = useState(false);
  if (!svg) return null;
  const alt = payment.any_amount ? copy.qrAltAnyAmount : fill(copy.qrAlt, { amount: `${payment.amount} ${payment.currency}` });

  const download = async () => {
    setFailed(false);
    try {
      const blob = await khqrCardPng(svg);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = payment.any_amount ? "khqr.png" : `khqr-${payment.amount}-${payment.currency}.png`.toLowerCase();
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setFailed(true);
    }
  };

  return (
    <div className="flex flex-col items-center gap-2" data-slot="khqr-card">
      <div className={cn("rounded-2xl transition-opacity motion-reduce:transition-none", dimmed && "opacity-30", className)}>
        <Image src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} alt={alt} width={320} height={480} unoptimized className="h-auto w-64 sm:w-72" />
      </div>
      <Button type="button" variant="outline" size="sm" onClick={download}>
        <DownloadIcon aria-hidden="true" />
        {copy.downloadCard}
      </Button>
      {failed ? (
        <p role="alert" className="text-xs text-destructive">
          {copy.downloadFailed}
        </p>
      ) : null}
    </div>
  );
}
