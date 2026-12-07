"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { CheckIcon } from "lucide-react";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { Fresh } from "@/components/shared/fresh";
import { notify } from "@/components/shared/toaster";
import { InvoiceDocument } from "@/features/sales-management/invoice-live-preview";
import { INVOICE_TEMPLATES, useInvoiceTemplate, type InvoiceTemplate } from "@/features/sales-management/invoice-template";
import { fill } from "@/features/sales-management/content";
import type { Customer } from "@/lib/types/customers";
import { useArrivalFocus } from "@/lib/use-focus";
import { cn } from "@/lib/utils";
import { templatePage } from "./content";

const PAGE_WIDTH = 640;
const MAX_SCALE = 0.62;
const MAX_HEIGHT = 544;

/** A page drawn at its real width and shrunk to fit its card, so a phone shows the whole width instead of a cropped middle */
function ScaledPage({ children }: { children: React.ReactNode }) {
  const frame = useRef<HTMLSpanElement>(null);
  const page = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState({ scale: MAX_SCALE, height: MAX_HEIGHT });
  useLayoutEffect(() => {
    const node = frame.current;
    if (!node) return;
    const measure = () => {
      const scale = Math.min(MAX_SCALE, (node.clientWidth - 16) / PAGE_WIDTH);
      const natural = page.current?.offsetHeight ?? 0;
      const height = Math.round(natural * scale) + 24;
      // Wide cards keep the thumbnail's fixed crop; a shrunk (phone) page shows in full
      setFit({ scale, height: scale < MAX_SCALE ? height : Math.min(MAX_HEIGHT, height) });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    <span ref={frame} className="pointer-events-none relative block overflow-hidden rounded-xl bg-muted/50" style={{ height: fit.height }}>
      <span ref={page} className="absolute top-3 left-1/2 block origin-top -translate-x-1/2" style={{ width: PAGE_WIDTH, scale: fit.scale }}>
        {children}
      </span>
    </span>
  );
}

/**
 * A sample code for the previews: finder squares and a fixed pattern of modules, drawn the way finance-service draws a KHQR (a 4-module
 * margin). It is not a payment code and does not scan: the previews have no bill.
 */
function sampleKhqrSvg(): string {
  const n = 29;
  const margin = 4;
  let seed = 11;
  const next = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const inFinder = (r: number, c: number) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  const finderDark = (r: number, c: number) => {
    const y = r >= n - 7 ? r - (n - 7) : r;
    const x = c >= n - 7 ? c - (n - 7) : c;
    return y === 0 || y === 6 || x === 0 || x === 6 || (y >= 2 && y <= 4 && x >= 2 && x <= 4);
  };
  const near = (r: number, c: number) => (r <= 7 && c <= 7) || (r <= 7 && c >= n - 8) || (r >= n - 8 && c <= 7);
  let path = "";
  for (let r = 0; r < n; r += 1) {
    let c = 0;
    while (c < n) {
      const dark = (col: number) => (inFinder(r, col) ? finderDark(r, col) : near(r, col) ? false : next() < 0.5);
      if (!dark(c)) {
        c += 1;
        continue;
      }
      let end = c + 1;
      while (end < n && dark(end)) end += 1;
      path += `M${c + margin} ${r + margin}h${end - c}v1h-${end - c}z`;
      c = end;
    }
  }
  const size = n + margin * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
}

const SAMPLE_QR = sampleKhqrSvg();

const SAMPLE_CUSTOMER = { customer_name: templatePage.sampleCustomer, anonymized_at: null, address: "Phnom Penh", phone_number: "012 345 678", email: null } as unknown as Customer;

export function InvoiceTemplateScreen() {
  return (
    <Fresh>
      <Screen />
    </Fresh>
  );
}

function Screen() {
  const { root } = useArrivalFocus("h2");
  const { rows } = useBusinessRows();
  const business = rows.business;
  const [template, choose] = useInvoiceTemplate(business.business_id);
  const rate = business.exchange_rate || 4100;
  const lines = [
    { key: "a", description: templatePage.sampleLines[0], sku: null, quantity: 4, price: 12.5, amount: 50 },
    { key: "b", description: templatePage.sampleLines[1], sku: null, quantity: 2, price: 8, amount: 16 },
  ];

  function pick(next: InvoiceTemplate) {
    if (next === template) return;
    choose(next);
    notify({ title: templatePage.chosen.title, text: fill(templatePage.chosen.text, { name: templatePage[next].name }) });
  }

  return (
    <div ref={root} className="flex flex-col gap-6">
      <div>
        <h2 tabIndex={-1} className="text-xl font-semibold outline-none">{templatePage.title}</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{templatePage.subtitle}</p>
      </div>
      <div role="radiogroup" aria-label={templatePage.group} className="grid gap-5 xl:grid-cols-2">
        {INVOICE_TEMPLATES.map((value) => {
          const active = template === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={active}
              data-template-option={value}
              onClick={() => pick(value)}
              className={cn(
                "group flex min-w-0 flex-col gap-4 rounded-2xl border bg-card p-4 text-left outline-none transition-shadow focus-visible:ring-3 focus-visible:ring-ring/50",
                active ? "border-primary ring-2 ring-primary/30" : "hover:shadow-md",
              )}
            >
              <ScaledPage>
                  <InvoiceDocument
                    business={business}
                    number="INV-2026-0001"
                    customer={SAMPLE_CUSTOMER}
                    issued="2026-11-19"
                    due="2026-12-05"
                    branchName="Main Branch"
                    currency="USD"
                    lines={lines}
                    subtotal={66}
                    discount={0}
                    tax={0}
                    total={66}
                    other={{ amount: 66 * rate, currency: "KHR" }}
                    rate={rate}
                    notes=""
                    template={value}
                    pay={{ khqrSvg: SAMPLE_QR, billNo: null }}
                  />
              </ScaledPage>
              <span className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="block text-base font-semibold">{templatePage[value].name}</span>
                  <span className="block text-sm text-muted-foreground">{templatePage[value].text}</span>
                </span>
                <span className={cn("flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium", active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground group-hover:text-foreground")}>
                  {active ? <CheckIcon aria-hidden="true" className="size-3.5" /> : null}
                  {active ? templatePage.selected : templatePage.choose}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">{templatePage.note}</p>
    </div>
  );
}
