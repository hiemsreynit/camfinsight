/** An SVG as a data URL, for an image: the markup is drawn by our own service, never taken from a third party */
export function svgSource(svg: string): string {
  const bytes = new TextEncoder().encode(svg);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}
