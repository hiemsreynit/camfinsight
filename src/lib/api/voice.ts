import "server-only";

import { api } from "./client";

export type VoiceLanguage = "km" | "en";

export type VoiceTextDraftRequest = {
  text: string;
  language?: VoiceLanguage | null;
};

export type JobAccepted = {
  job_id: string;
  status?: string;
  poll_url: string;
};

export async function transcribeVoiceNote(
  input: FormData | { file: File | Blob; language?: VoiceLanguage | null },
): Promise<JobAccepted> {
  let form: FormData;
  if (input instanceof FormData) {
    form = input;
  } else {
    form = new FormData();
    form.append("file", input.file);
    if (input.language) {
      form.append("language", input.language);
    }
  }
  return api<JobAccepted>("/ai/voice/transcribe", { method: "POST", body: form });
}

export const draftInvoiceFromVoiceText = (body: VoiceTextDraftRequest) =>
  api<JobAccepted>("/ai/voice/invoice-draft", { method: "POST", body });


/** A background job of the AI service (GET /ai/jobs/{id}): `result` or `error` once it has finished */
export type AiJob<T> = {
  job_id: string;
  status: "pending" | "running" | "succeeded" | "failed" | "cancelled";
  result?: T | null;
  error?: { code?: string; message?: string } | string | null;
};

export const getAiJob = <T,>(jobId: string) => api<AiJob<T>>(`/ai/jobs/${encodeURIComponent(jobId)}`);

export type VoiceTranscription = { text: string; language?: VoiceLanguage | null; language_uncertain?: boolean };

/** The job result of POST /ai/voice/invoice-draft (`VoiceInvoiceDraft`); amounts are decimal strings */
export type VoiceInvoiceDraft = {
  invoice: { due_date?: string | null; invoice_date?: string | null; currency?: "USD" | "KHR" | null; discount_amount?: string | null; total_amount?: string | null; notes?: string | null };
  invoice_items: { description?: string | null; quantity?: string | null; unit_price?: string | null; item_id?: string | null }[];
  review?: { transcript?: string | null; spoken_customer_name?: string | null; missing_fields?: string[]; ambiguous_fields?: string[] };
};
