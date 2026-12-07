import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/sales-management/content";
import { VoiceInvoiceScreen } from "@/features/sales-management/voice-invoice-screen";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.voiceInvoice };

export default function VoiceInvoicePage() {
  return (
    <Suspense fallback={null}>
      <VoiceInvoiceScreen />
    </Suspense>
  );
}
