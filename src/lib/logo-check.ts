export const LOGO_MAX_BYTES = 5 * 1024 * 1024;

export type LogoCheck = "empty" | "LOGO_TOO_LARGE" | "INVALID_LOGO_FILE" | "ok";

export async function checkLogo(file: File): Promise<LogoCheck> {
  if (file.size === 0) return "empty";
  if (file.size > LOGO_MAX_BYTES) return "LOGO_TOO_LARGE";
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const starts = (bytes: number[], offset = 0) => bytes.every((byte, i) => head[offset + i] === byte);
  const png = starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const jpeg = starts([0xff, 0xd8, 0xff]);
  const webp = starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8);
  return png || jpeg || webp ? "ok" : "INVALID_LOGO_FILE";
}
