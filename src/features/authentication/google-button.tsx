"use client";

import Image from "next/image";
import { Button } from "@/components/ui/button";
import { google } from "./content";

export function GoogleButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <Button type="button" variant="outline" size="lg" disabled={disabled} onClick={onClick} className="h-12 w-full gap-3 text-base font-medium">
      <span className="grid size-7 place-items-center rounded-md border bg-white">
        <Image src="/auth/google-mark.svg" alt="" width={16} height={16} unoptimized />
      </span>
      {google.button}
    </Button>
  );
}
