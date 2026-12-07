"use client";

import { ArrowLeftRightIcon, GlobeIcon, MailIcon, MapPinIcon, PhoneIcon, StoreIcon } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import type { BusinessSettings } from "@/lib/api/business";
import { fill } from "@/lib/fill";
import { formatDate, formatWhole } from "@/lib/format";
import { initialsOf } from "@/lib/initials";
import { businessView } from "./content";
import { DetailRow, DetailRows } from "./detail-rows";

const LOGO_CACHE_PREFIX = "lv_biz_logo:";

export function readCachedLogo(logoKey?: string | null): string | null {
  if (!logoKey || typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(`${LOGO_CACHE_PREFIX}${logoKey}`);
  } catch {
    return null;
  }
}

export async function cacheLogoFile(logoKey: string | null | undefined, file: File): Promise<void> {
  if (!logoKey || typeof window === "undefined") return;
  const dataUrl = await new Promise<string | null>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
  if (!dataUrl) return;
  try {
    window.localStorage.setItem(`${LOGO_CACHE_PREFIX}${logoKey}`, dataUrl);
  } catch {
    // Ignore storage quota errors
  }
}

export function resolveBusinessLogo(business: BusinessSettings): string | null {
  return readCachedLogo(business.logo) ?? business.logo_url ?? business.logo ?? null;
}

export function LogoTile({ name, logo, className }: { name: string; logo?: string | null; className?: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const canShowLogo = Boolean(logo && logo !== failedSrc);
  return (
    <span
      aria-hidden="true"
      data-slot="logo-tile"
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-highlight font-semibold text-highlight-foreground ${className ?? "size-16 text-xl"}`}
    >
      {canShowLogo && logo ? (
        <Image
          src={logo}
          alt=""
          width={128}
          height={128}
          unoptimized
          onError={() => setFailedSrc(logo)}
          className="size-full object-cover"
        />
      ) : (
        initialsOf(name)
      )}
    </span>
  );
}

export function BusinessView({ business }: { business: BusinessSettings }) {
  const logoSrc = resolveBusinessLogo(business);
  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="flex items-center gap-4 border-b bg-accent/40 p-5">
        <LogoTile name={business.business_name} logo={logoSrc} className="size-20 text-2xl ring-4 ring-card" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-xl font-semibold wrap-anywhere">{business.business_name}</span>
          <div data-since className="flex flex-wrap gap-x-1.5 text-sm">
            <span className="text-muted-foreground">{businessView.since}</span>
            <span className="font-medium">{formatDate(business.created_at)}</span>
          </div>
        </div>
      </div>
      <DetailRows>
        <DetailRow icon={StoreIcon} label={businessView.name}>
          {business.business_name}
        </DetailRow>
        <DetailRow icon={ArrowLeftRightIcon} label={businessView.exchangeRate}>
          {fill(businessView.rate, { exchange_rate: formatWhole(business.exchange_rate) })}
        </DetailRow>
        <DetailRow icon={GlobeIcon} label={businessView.country}>
          {business.country || businessView.notSet}
        </DetailRow>
        <DetailRow icon={MapPinIcon} label={businessView.address}>
          {business.address || businessView.notSet}
        </DetailRow>
        <DetailRow icon={PhoneIcon} label={businessView.phone}>
          {business.phone_number || businessView.notSet}
        </DetailRow>
        <DetailRow icon={MailIcon} label={businessView.email}>
          {business.email}
        </DetailRow>
      </DetailRows>
    </section>
  );
}
