import { expect, test } from "@playwright/test";
import { shortBankDescription } from "../../src/lib/bank-description";
import {
  characterCount,
  cutToCharacters,
  fileProblem,
  MAX_FILE_BYTES,
  MAX_FILE_NAME,
  MAX_RETURN_REASON,
  MAX_RULE_TEXT,
} from "../../src/features/banking/rules";

test("banking text limits count Unicode code points and retain complete characters", () => {
  const emoji = "🙂";

  expect(characterCount("a".repeat(MAX_RULE_TEXT))).toBe(MAX_RULE_TEXT);
  expect(characterCount(emoji.repeat(MAX_RULE_TEXT))).toBe(MAX_RULE_TEXT);
  expect(cutToCharacters(`${emoji}a`, 1)).toBe(emoji);
  expect(characterCount("a".repeat(MAX_RETURN_REASON))).toBe(MAX_RETURN_REASON);
});

test("statement file validation enforces supported formats and configured size and name limits", () => {
  expect(fileProblem("statement.csv", 1, "USD")).toBeNull();
  expect(fileProblem("statement.XLSX", 1, "USD")).toBeNull();
  expect(fileProblem("statement.pdf", 1, "USD")).toBe("TYPE");
  expect(fileProblem("statement.csv", MAX_FILE_BYTES + 1, "USD")).toBe("TOO_LARGE");
  expect(fileProblem(`${"a".repeat(MAX_FILE_NAME)}.csv`, 1, "USD")).toBe("NAME_TOO_LONG");
  expect(fileProblem("statement_KHR.csv", 1, "USD")).toBe("CURRENCY_MISMATCH");
});

test("BNK-D1 bank statement descriptions are shortened to who and where, with the bank under them", () => {
  const cases: [string, string, string | null][] = [
    ["PURCHASE AT YUN CHHENGLY ON Nov 20, 2026 07:42 AM ORIGINAL AMOUNT 2,500.00 KHR REMARK: REF# 100FT40448290706 PURCHASE# 179513535519455 APV 558548", "Purchase at YUN CHHENGLY", null],
    ["PURCHASE AT Hoeurn Rathanak ON Nov 19, 2026 05:07 PM BANK KB PRASAC Bank Plc ORIGINAL AMOUNT 1,500.00 KHR REF# 100FT40443210857 BAKONG# bbd25fc4 REMARK:", "Purchase at Hoeurn Rathanak", "KB PRASAC Bank"],
    ["PURCHASE AT ផាឌីត តន្ត្រីទៅ ON Nov 20, 2026 07:41 AM BANK ACLEDA Bank Plc. ORIGINAL AMOUNT 3,000.00 KHR REF# 100FT40448283639 BAKONG# aa51cbce REMARK:", "Purchase at ផាឌីត តន្ត្រីទៅ", "ACLEDA Bank"],
    ["PAYMENT FROM PHORN SOTHEARA 0962740054 BANK ACLEDA Bank Plc. ORIGINAL AMOUNT 4,700.00 KHR AT SREYNIT HIEM ON Nov 19, 2026 05:04 PM REMARK: 63234590631 KHQR | APV: | Purchase #: REF# 100FT40443162671 TRAN# HASH# 8b025180", "Payment from PHORN SOTHEARA", "ACLEDA Bank · KHQR"],
    ["PAYMENT TO Smart Mobile (PIN-less) 010766027 ORIGINAL AMOUNT 1.00 USD REF# 100FT40232861815 EXT# 2508233005 ON Nov 01, 2026 07:06 PM REMARK:", "Payment to Smart Mobile (PIN-less)", null],
    ["FUNDS RECEIVED FROM HORT SOKNIKA (010 611 015) ORIGINAL AMOUNT 5,700.00 KHR REF# 100FT38527914181 ON Aug 03, 2026 05:16 PM REMARK:", "Received from HORT SOKNIKA", null],
    ["FUNDS TRANSFERRED TO HIEM SREYNIT 501199498 ORIGINAL AMOUNT 0.75 USD REF# 100FT39186381419 ON Oct 01, 2026 05:16 PM REMARK:", "Transfer to HIEM SREYNIT", null],
    ["KHQR Code Transfer to SOK DARA (012345678)|Description:Payment", "Transfer to SOK DARA", null],
  ];
  for (const [raw, text, bank] of cases) {
    const short = shortBankDescription(raw);
    expect(short.text, raw).toBe(text);
    expect(short.bank, raw).toBe(bank);
    expect(short.shortened).toBe(true);
  }
  // Not a bank record: shown as it is
  expect(shortBankDescription("Receipt RCP-2026-0001 · NEANG-SMC")).toEqual({ text: "Receipt RCP-2026-0001 · NEANG-SMC", bank: null, shortened: false });
  expect(shortBankDescription(null).text).toBe("");
});
