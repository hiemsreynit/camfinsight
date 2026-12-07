export type Rgb = readonly [number, number, number];

export type DrawOp =
  | { k: "text"; x: number; y: number; s: string; size: number; bold: boolean; color: Rgb }
  | { k: "line"; x1: number; y1: number; x2: number; y2: number; w: number; color: Rgb }
  | { k: "rect"; x: number; y: number; w: number; h: number; fill?: Rgb; stroke?: Rgb; lw?: number };

export type PageModel = { ops: DrawOp[] };

/** A4 portrait in points */
export const PAGE_WIDTH = 595.28;
export const PAGE_HEIGHT = 841.89;

const SPECIAL: Record<string, number> = { "…": 0x85, "–": 0x96, "—": 0x97, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95 };

export function normalize(text: string): string {
  let out = "";
  for (const ch of text.replace(/៛/g, "KHR ").replace(/−/g, "-").replace(/ | /g, " ")) {
    const code = ch.codePointAt(0)!;
    out += code < 256 || ch in SPECIAL ? ch : "?";
  }
  return out;
}

const encode = (ch: string): number => SPECIAL[ch] ?? ch.charCodeAt(0);

// ---- Width tables (Helvetica AFM), characters 32 to 126 --------------------------------------------------------
const REGULAR = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
  975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
  333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];
// Outside ASCII: the periodcentered, ellipsis, dashes, quotes, bullet and multiply; any other Latin-1 letter is about 556
const OTHER: Record<number, [number, number]> = {
  0xb7: [278, 278], 0x85: [1000, 1000], 0x96: [556, 556], 0x97: [1000, 1000], 0x91: [222, 278], 0x92: [222, 278], 0x93: [333, 500], 0x94: [333, 500], 0x95: [350, 350], 0xd7: [584, 584], 0xa0: [278, 278],
};

function charWidth(ch: string, bold: boolean): number {
  const code = encode(ch);
  if (code >= 32 && code <= 126) return (bold ? BOLD : REGULAR)[code - 32];
  const other = OTHER[code];
  if (other) return other[bold ? 1 : 0];
  return 556;
}

/** The width of a text in points */
export function textWidth(text: string, size: number, bold = false): number {
  let total = 0;
  for (const ch of normalize(text)) total += charWidth(ch, bold);
  return (total * size) / 1000;
}

export function wrapText(text: string, size: number, bold: boolean, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of normalize(text).split("\n")) {
    let line = "";
    const push = () => {
      lines.push(line);
      line = "";
    };
    for (const word of paragraph.split(" ")) {
      const candidate = line === "" ? word : `${line} ${word}`;
      if (textWidth(candidate, size, bold) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line !== "") push();
      if (textWidth(word, size, bold) <= maxWidth) {
        line = word;
        continue;
      }
      // A long word: break it by letters
      for (const ch of word) {
        if (textWidth(line + ch, size, bold) > maxWidth && line !== "") push();
        line += ch;
      }
    }
    lines.push(line);
  }
  return lines;
}

// ---- The file --------------------------------------------------------------------------------------------------
const num = (value: number) => (Math.round(value * 100) / 100).toString();
const colour = (rgb: Rgb) => rgb.map((c) => num(c)).join(" ");

/** A PDF string literal of the text, WinAnsi bytes written as octal escapes where they aren't plain ASCII */
function literal(text: string): string {
  let out = "(";
  for (const ch of normalize(text)) {
    const code = encode(ch);
    if (ch === "\\" || ch === "(" || ch === ")") out += `\\${ch}`;
    else if (code >= 32 && code <= 126) out += ch;
    else out += `\\${code.toString(8).padStart(3, "0")}`;
  }
  return out + ")";
}

function contentOf(page: PageModel): string {
  const out: string[] = [];
  for (const op of page.ops) {
    if (op.k === "text") {
      out.push(`BT /${op.bold ? "F2" : "F1"} ${num(op.size)} Tf ${colour(op.color)} rg 1 0 0 1 ${num(op.x)} ${num(PAGE_HEIGHT - op.y)} Tm ${literal(op.s)} Tj ET`);
    } else if (op.k === "line") {
      out.push(`${num(op.w)} w ${colour(op.color)} RG ${num(op.x1)} ${num(PAGE_HEIGHT - op.y1)} m ${num(op.x2)} ${num(PAGE_HEIGHT - op.y2)} l S`);
    } else {
      const geometry = `${num(op.x)} ${num(PAGE_HEIGHT - op.y - op.h)} ${num(op.w)} ${num(op.h)} re`;
      if (op.fill) out.push(`${colour(op.fill)} rg ${geometry} f`);
      if (op.stroke) out.push(`${num(op.lw ?? 0.5)} w ${colour(op.stroke)} RG ${geometry} S`);
    }
  }
  return out.join("\n");
}

export function buildPdf(pages: PageModel[], title: string): Uint8Array {
  const objects: string[] = [];
  const pageIds: number[] = [];
  // 1 catalog, 2 pages, 3 and 4 fonts, 5 info; pages follow
  const first = 6;
  pages.forEach((_, index) => pageIds.push(first + index * 2));
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`;
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objects[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
  objects[5] = `<< /Title ${literal(title)} /Producer (CamFinSight) >>`;
  pages.forEach((page, index) => {
    const id = pageIds[index];
    const stream = contentOf(page);
    objects[id] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(PAGE_WIDTH)} ${num(PAGE_HEIGHT)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${id + 1} 0 R >>`;
    objects[id + 1] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });

  // Everything is Latin-1 text, so a character is a byte; the header comment carries four high bytes
  let body = "%PDF-1.4\n%âãÏÓ\n";
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = body.length;
    body += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xref = body.length;
  let table = `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) table += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  body += `${table}trailer\n<< /Size ${objects.length} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF`;
  const bytes = new Uint8Array(body.length);
  for (let i = 0; i < body.length; i++) bytes[i] = body.charCodeAt(i) & 0xff;
  return bytes;
}
