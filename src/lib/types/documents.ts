export type ReadStatus = "READ" | "UNREADABLE";

/** `documents.extraction.fields.<name>`: the value read (null when not found), the model's confidence (0 to 100) and a flag */
export type ExtractedField = {
  value: string | number | null;
  confidence: number;
  flag: "LOW_CONFIDENCE" | "AMBIGUOUS_DATE" | "NOT_FOUND" | null;
};

export type ExtractedLine = { description: string; quantity: number; unit_price: number; amount: number };

/** `documents.extraction` (jsonb-shapes.md): one entry per field read, keyed by dictionary field name */
export type Extraction = {
  read_status: ReadStatus;
  fields: Record<string, ExtractedField>;
  lines: ExtractedLine[];
  /** Percent read from the document */
  tax_rate?: number | null;
};

export type Document = {
  document_id: string;
  business_id: string;
  /** varchar 255 */
  file_name: string;
  /** JPG, PNG or PDF; statements CSV or PDF */
  content_type: string;
  /** At most 10 MB */
  size_bytes: number;
  storage_key: string;
  extraction?: Extraction | null;
  created_at: string;
};

/** One field of the AI reading (`POST /ai/receipts/extract`), stored as received. The confidence scale is not
    confirmed (jsonb-shapes.md), so it is kept but never shown. */
export type ReceiptExtractionField<T = string | number> = {
  value: T | null;
  confidence?: number | null;
  source_text?: string | null;
};

export type ReceiptExtractionLine = {
  description?: ReceiptExtractionField<string> | null;
  quantity?: ReceiptExtractionField | null;
  unit_price?: ReceiptExtractionField | null;
  line_total?: ReceiptExtractionField | null;
  source_text?: string | null;
};

/** `documents.extraction` for a receipt: every field is optional; one AI could not find is missing or has `value` null */
export type ReceiptExtraction = {
  review_status?: string;
  engine?: string;
  overall_confidence?: number | null;
  vendor_name?: ReceiptExtractionField<string> | null;
  receipt_number?: ReceiptExtractionField<string> | null;
  receipt_date?: ReceiptExtractionField<string> | null;
  currency?: ReceiptExtractionField<string> | null;
  subtotal?: ReceiptExtractionField | null;
  tax_amount?: ReceiptExtractionField | null;
  total_amount?: ReceiptExtractionField | null;
  payment_method?: ReceiptExtractionField<string> | null;
  line_items?: ReceiptExtractionLine[] | null;
  issues?: unknown[] | null;
  raw_lines?: unknown[] | null;
};

/** `GET /receipts/{id}`'s `document`: the file's name, type and size (the storage key stays on the server) */
export type ReceiptDocument = {
  document_id: string;
  file_name: string;
  content_type: string;
  size_bytes: number;
};
