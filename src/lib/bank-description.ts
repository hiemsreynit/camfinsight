/**
 * Bank statement descriptions, shortened for lists. Banks put the whole transfer record in the description
 * ("PURCHASE AT YUN CHHENGLY ON Nov 20, 2026 07:42 AM ORIGINAL AMOUNT 2,500.00 KHR REMARK: REF# 100FT…"), and the
 * date, amount and currency already have their own columns. The list shows "Purchase at YUN CHHENGLY" with the bank
 * ("ACLEDA Bank · KHQR") under it; the full text stays on hover and in the record's details. Display only: nothing
 * stored changes. A description that doesn't look like a bank record is returned as it is.
 */

// Where the record's tail starts: everything after it is repeated elsewhere or is a reference number
const TAIL = /\s+(?:ON\s+[A-Z][a-z]{2}\s+\d{1,2},\s+\d{4}\b|ORIGINAL AMOUNT\b|REF#|REMARK:|TRAN#|HASH#|BAKONG#|PURCHASE#|APV\b|EXT#)|\s*\|/;
// The opening words, as a reader would say them
const VERBS: [RegExp, string][] = [
  [/^PURCHASE AT\s+/i, "Purchase at "],
  [/^PAYMENT FROM\s+/i, "Payment from "],
  [/^PAYMENT TO\s+/i, "Payment to "],
  [/^FUNDS RECEIVED FROM\s+/i, "Received from "],
  [/^FUNDS TRANSFERRED TO\s+/i, "Transfer to "],
  [/^KHQR Code Transfer to\s+/i, "Transfer to "],
  [/^QR Code Payment (from|to)\s+/i, "Payment $1 "],
];
const BANK = /\bBANK\s+([A-Za-z][A-Za-z.&\s-]*?)(?:\s+Plc\.?|\s+PLC\.?)?(?=\s+(?:ORIGINAL|AT|ON|REF#)\b|$)/;

export type ShortDescription = { text: string; bank: string | null; shortened: boolean };

export function shortBankDescription(raw: string | null | undefined): ShortDescription {
  const full = (raw ?? "").replace(/\s+/g, " ").trim();
  const verb = VERBS.find(([pattern]) => pattern.test(full));
  if (!verb) return { text: full, bank: null, shortened: false };
  let text = full.split(TAIL)[0];
  const bankMatch = text.match(BANK) ?? full.match(BANK);
  // The counterparty's bank and account number belong to the details, not the name
  text = text.replace(/\s+BANK\s+.*$/, "").replace(/\s*\(?\b\d[\d\s]{5,}\d\)?\s*$/, "").trim();
  text = text.replace(verb[0], verb[1]).replace(/\s+AT\s+[A-Z][A-Z\s]+$/, "").trim();
  const bank = bankMatch ? bankMatch[1].replace(/\s+/g, " ").trim() : null;
  const khqr = /\bKHQR\b/i.test(full) && !/^KHQR/i.test(full) ? "KHQR" : null;
  return { text: text || full, bank: [bank, khqr].filter(Boolean).join(" · ") || null, shortened: text !== full };
}
