import Image from "next/image";
import { cn } from "@/lib/utils";

export function Logo({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center text-xl", className)}>
      <Image
        src="/brand/camfinsight-logo.png"
        alt={name}
        width={1024}
        height={341}
        unoptimized
        priority
        className="h-[2.2em] w-auto dark:hidden"
      />
      <Image
        src="/brand/camfinsight-logo-dark.png"
        alt={name}
        width={1024}
        height={341}
        unoptimized
        priority
        className="hidden h-[2.2em] w-auto dark:block"
      />
    </span>
  );
}
