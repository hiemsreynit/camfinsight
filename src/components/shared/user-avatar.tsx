"use client";

import Image from "next/image";
import { useState } from "react";
import { initialsOf } from "@/lib/initials";
import { cn } from "@/lib/utils";

const PIC_CACHE_PREFIX = "lv_user_pic:";

export function cacheProfilePicture(pictureKey: string | null | undefined, file: File): Promise<void> {
  if (!pictureKey || typeof window === "undefined") return Promise.resolve();
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        if (typeof reader.result === "string") {
          localStorage.setItem(`${PIC_CACHE_PREFIX}${pictureKey}`, reader.result);
        }
      } catch {
        // Ignore storage quota errors
      }
      resolve();
    };
    reader.onerror = () => resolve();
    reader.readAsDataURL(file);
  });
}

export function clearCachedProfilePicture(pictureKey: string | null | undefined) {
  if (!pictureKey || typeof window === "undefined") return;
  try {
    localStorage.removeItem(`${PIC_CACHE_PREFIX}${pictureKey}`);
  } catch {
    // Ignore
  }
}

function readCachedPicture(pictureKey: string | null | undefined): string | null {
  if (!pictureKey || typeof window === "undefined") return null;
  try {
    return localStorage.getItem(`${PIC_CACHE_PREFIX}${pictureKey}`);
  } catch {
    return null;
  }
}

export function UserAvatar({ name, picture, className }: { name: string; picture?: string | null; className?: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const effectivePicture = readCachedPicture(picture) ?? picture ?? null;
  const canShowPicture = Boolean(effectivePicture && effectivePicture !== failedSrc);
  return (
    <span
      aria-hidden="true"
      data-slot="avatar"
      className={cn("flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent text-xs font-semibold text-accent-foreground", className)}
    >
      {canShowPicture && effectivePicture ? (
        <Image
          src={effectivePicture}
          alt=""
          width={96}
          height={96}
          unoptimized
          onError={() => setFailedSrc(effectivePicture)}
          className="size-full object-cover"
        />
      ) : (
        initialsOf(name)
      )}
    </span>
  );
}
