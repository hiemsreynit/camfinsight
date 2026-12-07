import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { page } from "./content";

/** Where the alerts go, in one line under the title: the app always, Telegram when it is connected */
export function DeliveryLine({ connected }: { connected: boolean | null }) {
  if (connected === null) return <Skeleton aria-hidden="true" className="mt-2 h-5 w-72 max-w-full" />;
  return (
    <p data-slot="delivery-line" className="mt-2 text-sm text-muted-foreground">
      {page.deliveryApp} {connected ? page.deliveryTelegramOn : page.deliveryTelegramOff}{" "}
      <Link href="/notifications/preferences" className="font-medium text-foreground underline underline-offset-4 hover:text-primary">
        {connected ? page.deliveryManage : page.deliverySetUp}
      </Link>
    </p>
  );
}
