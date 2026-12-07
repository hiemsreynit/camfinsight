import "server-only";

import { type DemoDb, domainState } from "./store";
import { newId } from "./util";

/**
 * Stored files of the demo: uploads kept in the visitor's sandbox, and generated sample documents.
 * A file's link is `${DEMO_GATEWAY}/demo-files/<id>/<name>`; the app turns links on the gateway host into
 * `/api/storage/...`, whose route reads them back through `demoFetch` with the visitor's token.
 */

export const DEMO_GATEWAY = "http://demo-gateway.camfinsight.local";

type StoredFile = { bytes: Uint8Array; type: string; name: string };

const files = (db: DemoDb) => domainState(db, "core:files", () => new Map<string, StoredFile>());

const safeName = (name: string) => encodeURIComponent(name.replace(/[/\\]/g, "_") || "file");

/** Keeps an uploaded file in the sandbox and returns its link. */
export async function storeUpload(db: DemoDb, file: File | Blob, name?: string): Promise<{ url: string; name: string; size: number; type: string }> {
  const id = newId();
  const fileName = name ?? (file instanceof File ? file.name : "upload");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = file.type || "application/octet-stream";
  files(db).set(id, { bytes, type, name: fileName });
  return { url: `${DEMO_GATEWAY}/demo-files/${id}/${safeName(fileName)}`, name: fileName, size: bytes.length, type };
}

/**
 * A link to a generated sample document: an SVG receipt-style picture with these lines of text.
 * `kind` "pdf" makes a one-page PDF instead.
 */
export function sampleDocumentUrl(title: string, lines: string[] = [], kind: "image" | "pdf" = "image"): string {
  const payload = Buffer.from(JSON.stringify({ title, lines }), "utf8").toString("base64url");
  return `${DEMO_GATEWAY}/demo-files/sample/${kind}/${payload}/${safeName(`${title}.${kind === "pdf" ? "pdf" : "svg"}`)}`;
}

const escapeXml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);

function sampleSvg(title: string, lines: string[]): string {
  const rows = lines
    .slice(0, 18)
    .map((line, i) => `<text x="28" y="${118 + i * 26}" font-size="15" fill="#334155">${escapeXml(line)}</text>`)
    .join("");
  const height = Math.max(360, 160 + Math.min(lines.length, 18) * 26);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="${height}" viewBox="0 0 420 ${height}">
<rect width="100%" height="100%" fill="#fffdf7"/>
<rect x="12" y="12" width="396" height="${height - 24}" fill="none" stroke="#e2e8f0"/>
<text x="28" y="56" font-size="20" font-weight="700" fill="#0f172a">${escapeXml(title)}</text>
<text x="28" y="82" font-size="12" fill="#64748b">Sample document · CamFinSight demo</text>
<line x1="28" y1="96" x2="392" y2="96" stroke="#cbd5e1" stroke-dasharray="4 4"/>
${rows}
</svg>`;
}

/** A minimal valid one-page PDF with the title and lines in Helvetica. */
export function samplePdf(title: string, lines: string[]): Uint8Array {
  const esc = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`).replace(/[^\x20-\x7e]/g, "?");
  const text = [
    "BT /F1 20 Tf 56 780 Td (" + esc(title) + ") Tj ET",
    "BT /F1 10 Tf 56 760 Td (Sample document - CamFinSight demo) Tj ET",
    ...lines.slice(0, 40).map((line, i) => `BT /F1 12 Tf 56 ${730 - i * 18} Td (${esc(line)}) Tj ET`),
  ].join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(text, "latin1")} >>\nstream\n${text}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, "latin1"));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(out, "latin1"));
}

/** The response for a `/demo-files/...` path, or null when there is no such file. */
export function serveFile(db: DemoDb | null, path: string): Response | null {
  const parts = path.split("/").filter(Boolean); // ["demo-files", ...]
  if (parts[1] === "sample") {
    try {
      const { title, lines } = JSON.parse(Buffer.from(parts[3], "base64url").toString("utf8")) as { title: string; lines: string[] };
      if (parts[2] === "pdf") {
        return new Response(samplePdf(title, lines) as BodyInit, { headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${title}.pdf"` } });
      }
      return new Response(sampleSvg(title, lines), { headers: { "content-type": "image/svg+xml", "cache-control": "private, max-age=3600" } });
    } catch {
      return null;
    }
  }
  if (!db) return null;
  const file = files(db).get(parts[1]);
  if (!file) return null;
  return new Response(file.bytes as BodyInit, {
    headers: { "content-type": file.type, "content-disposition": `inline; filename="${encodeURIComponent(file.name)}"` },
  });
}
