export type FileKind = "jpeg" | "png" | "webp" | "pdf";

/** What `Blob.slice` and `arrayBuffer` give: a `File` from the browser, or the one a server action receives */
type Readable = { slice: (start?: number, end?: number) => { arrayBuffer: () => Promise<ArrayBuffer> } };

const startsWith = (bytes: Uint8Array, at: number, signature: readonly number[]) => signature.every((byte, index) => bytes[at + index] === byte);

const JPEG = [0xff, 0xd8, 0xff];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];
const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d];

/** The kind of a file's bytes (its first 12): the file's name and its declared type are not asked */
export function kindOfBytes(bytes: Uint8Array): FileKind | null {
  if (startsWith(bytes, 0, JPEG)) return "jpeg";
  if (startsWith(bytes, 0, PNG)) return "png";
  if (startsWith(bytes, 0, RIFF) && startsWith(bytes, 8, WEBP)) return "webp";
  if (startsWith(bytes, 0, PDF)) return "pdf";
  return null;
}

/** A JPG, PNG, WebP or PDF by its first bytes; null for anything else, and for an empty file */
export async function fileKind(file: Readable): Promise<FileKind | null> {
  return kindOfBytes(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
}
