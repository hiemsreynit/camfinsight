"use client";

import { XIcon } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { WarningNotice } from "@/components/shared/warning-notice";
import { Button } from "@/components/ui/button";
import { accept } from "./content";

export function ContactBanner() {
  const params = useSearchParams();
  const [dismissed, setDismissed] = useState(false);
  if (dismissed || params.get("transfer") !== "accepted") return null;
  return (
    <WarningNotice className="items-start">
      <div data-banner="contact-email" className="flex items-start justify-between gap-3">
        <p className="text-sm">{accept.banner}</p>
        <Button type="button" variant="ghost" size="icon" aria-label={accept.dismiss} className="-my-2 -mr-2 size-10 shrink-0" onClick={() => setDismissed(true)}>
          <XIcon aria-hidden="true" />
        </Button>
      </div>
    </WarningNotice>
  );
}
