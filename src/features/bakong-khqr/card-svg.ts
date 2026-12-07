import type { Currency } from "@/lib/types/financial-accounts";
import { KHQR_WORDMARK } from "./khqr-logo";

/** What a KHQR card shows. A card with an amount names the shop and the sum; a card for any amount is the code alone. */
export type KhqrCardInput = {
  /** The QR drawn by the service */
  qrSvg: string;
  /** The payer chooses the amount: no name, no sum */
  anyAmount: boolean;
  merchantName?: string | null;
  amount: number;
  currency: Currency;
  /** Printed above the any-amount card */
  caption: string;
};

/** The red of the KHQR mark itself */
const RED = "#DD222D";
const FONT = "'Noto Sans','Noto Sans Khmer','Segoe UI',system-ui,sans-serif";

const usdNumber = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const khrNumber = new Intl.NumberFormat("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 });

/** `$ 40.00` or `៛ 160,400`: the symbol, a space, the figure */
export function cardAmount(amount: number, currency: Currency): string {
  return currency === "KHR" ? `៛ ${khrNumber.format(amount)}` : `$ ${usdNumber.format(amount)}`;
}

/** Text goes into the markup only through this: a shop name is typed by a person */
export function escapeXml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

/** The KHQR wordmark in white, `height` tall and centred on (cx, cy) */
function wordmark(cx: number, cy: number, height: number): string {
  const scale = height / KHQR_WORDMARK.height;
  const x = cx - (KHQR_WORDMARK.width * scale) / 2;
  const y = cy - height / 2;
  return `<path fill="#fff" transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${scale.toFixed(5)})" d="${KHQR_WORDMARK.path}"/>`;
}

/** The red band: rounded at the top, its lower right corner folded away */
function header(width: number, top: number): string {
  const height = 64;
  const radius = 22;
  const fold = 26;
  const bottom = top + height;
  return (
    `<path fill="${RED}" d="M0,${top + radius}a${radius},${radius} 0 0 1 ${radius},-${radius}H${width - radius}a${radius},${radius} 0 0 1 ${radius},${radius}` +
    `V${bottom - fold}L${width - fold},${bottom}H0z"/>` +
    wordmark(width / 2, top + 32, 26)
  );
}

/** The currency sign in the middle of the code: `$` or `៛`, white on a black disc. The white square behind it hides about 4% of the modules, well inside the 15% error correction M can repair */
function centreMark(cx: number, cy: number, currency: Currency): string {
  const sign = currency === "KHR" ? "៛" : "$";
  return (
    `<rect x="${cx - 26}" y="${cy - 26}" width="52" height="52" rx="13" fill="#fff"/>` +
    `<circle cx="${cx}" cy="${cy}" r="20" fill="#000"/>` +
    `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" font-size="${currency === "KHR" ? 34 : 27}" font-weight="700" fill="#fff">${sign}</text>`
  );
}

function qrImage(qrSvg: string, x: number, y: number, size: number, currency: Currency): string {
  const href = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg)}`;
  return `<image href="${href}" x="${x}" y="${y}" width="${size}" height="${size}"/>${centreMark(x + size / 2, y + size / 2, currency)}`;
}

/** The card as one self-contained SVG, shown as an image and also what is downloaded. */
export function khqrCardSvg(input: KhqrCardInput): string {
  if (input.anyAmount) {
    const width = 300;
    const qr = 262;
    const top = 34;
    const qrY = top + 64 + 10;
    const height = qrY + qr + 16;
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height + 6}" width="${width}" height="${height + 6}">` +
      `<text x="${width / 2}" y="20" text-anchor="middle" font-family="${FONT}" font-size="15" font-style="italic" fill="#333">${escapeXml(input.caption)}</text>` +
      `<rect x="0.5" y="${top + 0.5}" width="${width - 1}" height="${height - top - 1}" rx="22" fill="#fff" stroke="#e3e3e3"/>` +
      header(width, top) +
      qrImage(input.qrSvg, (width - qr) / 2, qrY, qr, input.currency) +
      `</svg>`
    );
  }
  const width = 320;
  const qr = 284;
  const name = (input.merchantName ?? "").trim();
  const nameBlock = name ? 40 : 0;
  const amountY = 64 + 36 + nameBlock + 28;
  const divider = amountY + 26;
  const qrY = divider + 10;
  const height = qrY + qr + 16;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height + 6}" width="${width}" height="${height + 6}">` +
    `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="22" fill="#fff" stroke="#e3e3e3"/>` +
    header(width, 0) +
    (name ? `<text x="30" y="${64 + 38}" font-family="${FONT}" font-size="17" fill="#333">${escapeXml(name)}</text>` : "") +
    `<text x="30" y="${amountY}" font-family="${FONT}" font-size="30" font-weight="600" fill="#111">${escapeXml(cardAmount(input.amount, input.currency))}</text>` +
    `<line x1="30" y1="${divider}" x2="${width - 30}" y2="${divider}" stroke="#bdbdbd" stroke-width="1.5" stroke-dasharray="6 5"/>` +
    qrImage(input.qrSvg, (width - qr) / 2, qrY, qr, input.currency) +
    `</svg>`
  );
}

/** The card as a PNG, drawn at twice its size so it prints sharply. Browser only. */
export async function khqrCardPng(svg: string): Promise<Blob> {
  const image = new Image();
  const loaded = new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("The card could not be drawn"));
  });
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await loaded;
  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth * scale;
  canvas.height = image.naturalHeight * scale;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("The card could not be drawn");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The card could not be saved"))), "image/png"));
}
