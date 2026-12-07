import type { VoiceInvoiceDraft } from "@/lib/api/voice";

/**
 * The Voice to invoice page hands its draft to the invoice form (/sales/invoices/new?from=voice) through the tab's
 * session storage: read once, then removed. Nothing is stored on the server until the form is saved.
 */
export const VOICE_DRAFT_KEY = "camfinsight:voice-invoice-draft";
const KEY = VOICE_DRAFT_KEY;

export type VoiceHandoff = { draft: VoiceInvoiceDraft; transcript: string };

export function keepVoiceDraft(value: VoiceHandoff): boolean {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function takeVoiceDraft(): VoiceHandoff | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return raw ? (JSON.parse(raw) as VoiceHandoff) : null;
  } catch {
    return null;
  }
}
