import { expect, test } from "@playwright/test";
import { cardAmount, escapeXml, khqrCardSvg, type KhqrCardInput } from "../../src/features/bakong-khqr/card-svg";

// The KHQR card the pay dialog shows and downloads: logic that needs no backend and no browser.

const QR = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path d="M0,0h1v1h-1z"/></svg>';
const input = (overrides: Partial<KhqrCardInput> = {}): KhqrCardInput => ({ qrSvg: QR, anyAmount: false, merchantName: "Coffee Khlaing", amount: 40, currency: "USD", caption: "Scan. Pay. Done.", ...overrides });

test("the amount is the symbol, a space and the figure: $ 40.00, ៛ 160,400", () => {
  expect(cardAmount(40, "USD")).toBe("$ 40.00");
  expect(cardAmount(0.85, "USD")).toBe("$ 0.85");
  expect(cardAmount(1234.5, "USD")).toBe("$ 1,234.50");
  expect(cardAmount(160400, "KHR")).toBe("៛ 160,400");
});

test("a card with an amount names the shop and the sum, under the red KHQR band", () => {
  const svg = khqrCardSvg(input());
  expect(svg).toContain("Coffee Khlaing");
  expect(svg).toContain("$ 40.00");
  expect(svg).toContain('stroke-dasharray'); // the dashed divider
  expect(svg).not.toContain("Scan. Pay. Done.");
});

test("a card for any amount is the code alone, with the caption above it", () => {
  const svg = khqrCardSvg(input({ anyAmount: true, merchantName: "Coffee Khlaing", amount: 40 }));
  expect(svg).toContain("Scan. Pay. Done.");
  expect(svg).not.toContain("Coffee Khlaing");
  expect(svg).not.toContain("$ 40.00");
});

test("a shop with no name leaves the name line out", () => {
  const svg = khqrCardSvg(input({ merchantName: null }));
  expect(svg).toContain("$ 40.00");
  expect(svg).not.toContain(">null<");
});

test("a shop name typed by a person can never become markup", () => {
  const svg = khqrCardSvg(input({ merchantName: `<script>alert(1)</script> & "Co" 'x'` }));
  expect(svg).not.toContain("<script");
  expect(svg).toContain("&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;Co&quot; &apos;x&apos;");
  expect(escapeXml("a<b>&\"'")).toBe("a&lt;b&gt;&amp;&quot;&apos;");
});

test("the middle of the code carries the currency sign: $ for USD, ៛ for KHR, on both templates", () => {
  const sign = (svg: string) => [...svg.matchAll(/font-weight="700" fill="#fff">([^<]+)</g)].map((m) => m[1]);
  expect(sign(khqrCardSvg(input({ currency: "USD" })))).toEqual(["$"]);
  expect(sign(khqrCardSvg(input({ currency: "KHR", amount: 160400 })))).toEqual(["៛"]);
  expect(sign(khqrCardSvg(input({ currency: "KHR", anyAmount: true })))).toEqual(["៛"]);
});

test("the code goes in as an image of its own", () => {
  const svg = khqrCardSvg(input());
  expect(svg).toContain("<image href=\"data:image/svg+xml;charset=utf-8,");
  expect(svg).not.toContain('<path d="M0,0h1v1h-1z"'); // the code's own markup is not spliced into the card
});
