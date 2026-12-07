import type { ReceiptExtraction } from "@/lib/types/documents";
import type { ReceiptInput } from "@/lib/types/receipts";
import { fileKind } from "./file-signature";
import { extractionToSend, receiptFromReading } from "./receipt-reading";
import { isReadableByAi } from "./rules";

type PickedFile = { name: string; slice: (start?: number, end?: number) => { arrayBuffer: () => Promise<ArrayBuffer> } };

/**
 * What an upload sends: an image, by its bytes, is read by AI on every call, so a retried upload reads it again and no
 * reading is kept between tries; a PDF skips AI and goes with no reading; an image AI could not read goes with no reading
 * and no fields. `extract` and `create` are the calls to AI and to finance-service.
 */
export async function uploadWithReading<T>(
  file: PickedFile,
  branchId: string | null,
  { extract, create }: { extract: (file: PickedFile) => Promise<ReceiptExtraction | null>; create: (file: PickedFile, receipt: ReceiptInput) => Promise<T> },
): Promise<T> {
  let reading: ReceiptExtraction | null = null;
  if (isReadableByAi(await fileKind(file))) {
    try {
      reading = await extract(file);
    } catch {
      // AI could not read it: the receipt is saved with no reading and no fields
      reading = null;
    }
  }
  const input: ReceiptInput = { ...receiptFromReading(reading), extraction: extractionToSend(reading) };
  if (branchId) input.branch_id = branchId;
  return create(file, input);
}
