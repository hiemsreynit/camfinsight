import Image from "next/image";
import { cn } from "@/lib/utils";

const LOGO_DIR = "/landing/integrations";

const LOGOS = {
  shopify: { file: "shopify", width: 115, height: 36 },
  webill365: { file: "webill365", width: 143, height: 24 },
  bakong: { file: "bakong", width: 77, height: 36 },
} as const;

export type LogoProvider = keyof typeof LOGOS;

export function ProviderLogo({ provider, name, className }: { provider: LogoProvider; name: string; className?: string }) {
  const { file, width, height } = LOGOS[provider];
  return (
    <>
      <Image src={`${LOGO_DIR}/${file}.svg`} alt="" width={width} height={height} unoptimized className={cn("w-auto dark:hidden", className)} />
      <Image src={`${LOGO_DIR}/${file}-dark.svg`} alt="" width={width} height={height} unoptimized className={cn("hidden w-auto dark:block", className)} />
      <span className="sr-only">{name}</span>
    </>
  );
}
