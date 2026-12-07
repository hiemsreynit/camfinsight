import "server-only";

import { rng } from "../../core/util";

/** EMV tag-length-value, as KHQR payloads are built */
const tlv = (id: string, value: string) => `${id}${String(value.length).padStart(2, "0")}${value}`;

/** CRC-16/CCITT-FALSE, the checksum that ends every EMV QR payload */
function crc16(text: string): string {
  let crc = 0xffff;
  for (let i = 0; i < text.length; i++) {
    crc ^= text.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export type KhqrPayload = {
  account: string;
  merchant: string;
  city: string;
  amount: number | null;
  currency: "USD" | "KHR";
  reference: string;
  expiresAt: number;
};

/** A KHQR-shaped EMV string (sample only: it pays nobody) */
export function khqrString(p: KhqrPayload): string {
  const body =
    tlv("00", "01") +
    tlv("01", p.amount === null ? "11" : "12") +
    tlv("29", tlv("00", p.account.slice(0, 32))) +
    tlv("52", "5999") +
    tlv("53", p.currency === "KHR" ? "116" : "840") +
    (p.amount === null ? "" : tlv("54", p.currency === "KHR" ? String(Math.round(p.amount)) : p.amount.toFixed(2))) +
    tlv("58", "KH") +
    tlv("59", p.merchant.slice(0, 25)) +
    tlv("60", (p.city || "Phnom Penh").slice(0, 15)) +
    tlv("62", tlv("01", p.reference.slice(0, 25))) +
    tlv("99", tlv("00", String(p.expiresAt))) +
    "6304";
  return body + crc16(body);
}

const SIZE = 29;

/** A QR-looking SVG for a payload: real finder and timing patterns, data modules drawn from the payload's hash */
export function qrSvg(payload: string): string {
  const r = rng(payload);
  const dark: boolean[][] = Array.from({ length: SIZE }, () => Array.from({ length: SIZE }, () => r.chance(0.5)));
  const finder = (top: number, left: number) => {
    for (let y = -1; y <= 7; y++) {
      for (let x = -1; x <= 7; x++) {
        const row = top + y;
        const col = left + x;
        if (row < 0 || col < 0 || row >= SIZE || col >= SIZE) continue;
        const ring = Math.max(Math.abs(y - 3), Math.abs(x - 3));
        dark[row][col] = ring !== 2 && ring !== 4;
      }
    }
  };
  finder(0, 0);
  finder(0, SIZE - 7);
  finder(SIZE - 7, 0);
  for (let i = 8; i < SIZE - 8; i++) {
    dark[6][i] = i % 2 === 0;
    dark[i][6] = i % 2 === 0;
  }
  // The alignment pattern of a version-3 code
  for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) dark[22 + y][22 + x] = Math.max(Math.abs(y), Math.abs(x)) !== 1;
  const quiet = 2;
  let path = "";
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (dark[y][x]) path += `M${x + quiet} ${y + quiet}h1v1h-1z`;
  const full = SIZE + quiet * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}" shape-rendering="crispEdges"><rect width="${full}" height="${full}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
}
