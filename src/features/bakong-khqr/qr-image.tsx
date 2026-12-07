import Image from "next/image";
import { cn } from "@/lib/utils";

const SIZE = 256;

/**
 * The QR the service drew (an SVG), shown as an image: an SVG in an `img` runs no script and can't touch the page, so the markup is never
 * inserted. It sits on white whatever the theme, because a scanner needs dark modules on a light ground.
 */
export function QrImage({ svg, alt, dimmed = false, className }: { svg: string; alt: string; dimmed?: boolean; className?: string }) {
  return (
    <div data-slot="qr-image" className={cn("rounded-xl bg-white p-3 shadow-sm ring-1 ring-black/10 transition-opacity motion-reduce:transition-none", dimmed && "opacity-30", className)}>
      <Image src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} alt={alt} width={SIZE} height={SIZE} unoptimized className="size-52 sm:size-60" />
    </div>
  );
}
