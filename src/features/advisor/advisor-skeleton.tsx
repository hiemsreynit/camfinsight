import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { frame } from "./content";

/* The advisor fills the window below the top bar (h-16) and the main padding (py-6, md:py-8), so the
   page itself never scrolls: the conversation and the list scroll inside it, as in a chat app. */
// A chat fills the screen; on phones and short laptop screens the gaps are smaller so the messages get the room
export const WORKSPACE = "flex h-[calc(100dvh-7rem)] min-h-96 flex-col gap-3 sm:gap-4 md:h-[calc(100dvh-8rem)] [@media(min-height:821px)]:md:gap-6 print:h-auto";
export const COLUMNS = "grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-4 md:gap-6";
/** A slim icon rail (menu, new chat) when collapsed, the default on desktop; 16rem with the list when open */
export const columnsFor = (open: boolean) =>
  cn("md:transition-[grid-template-columns] md:duration-200 motion-reduce:transition-none", open ? "md:grid-cols-[16rem_minmax(0,1fr)]" : "md:grid-cols-[3rem_minmax(0,1fr)]");

export function FrameHeading() {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-3">
        <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
          {frame.title}
        </h1>
      </div>
      {/* Not on phones or short screens: the chat needs the room, and a new chat says the same */}
      <p className="hidden text-sm text-muted-foreground sm:block [@media(max-height:820px)]:hidden">{frame.text}</p>
    </div>
  );
}

export function ListSkeleton() {
  return (
    // Same shape as SessionList: it fills the column, rows are clipped, the footer sits at the bottom
    <div aria-busy="true" className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden rounded-xl border bg-card p-3">
      <Skeleton className="h-10 w-full shrink-0" />
      <Skeleton className="h-10 w-full shrink-0" />
      <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-hidden" aria-hidden="true">
        <Skeleton className="mx-3 mb-2 h-3 w-16 shrink-0" />
        {Array.from({ length: 14 }, (_, i) => (
          <div key={i} className="flex shrink-0 items-center gap-2 px-3 py-1.5">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Skeleton className={i % 3 === 1 ? "h-4 w-3/5" : "h-4 w-4/5"} />
              <Skeleton className="h-3 w-10" />
            </div>
            <Skeleton className="size-6 shrink-0 rounded-md" />
          </div>
        ))}
      </div>
      <Skeleton className="h-3 w-40 shrink-0" aria-hidden="true" />
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div aria-busy="true" className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden rounded-xl border bg-card p-4">
      {/* A question and its answer at the top, the composer pinned at the bottom, as on the real screen */}
      <div aria-hidden="true" className="flex min-h-0 w-full flex-1 flex-col gap-4 overflow-hidden">
        <Skeleton className="ml-auto h-10 w-2/3 shrink-0" />
        <div className="flex shrink-0 flex-col gap-2">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
      <Skeleton aria-hidden="true" className="h-14 w-full shrink-0 rounded-xl" />
    </div>
  );
}

export function AdvisorFallback() {
  return (
    <div className={WORKSPACE}>
      <FrameHeading />
      <div className={cn(COLUMNS, columnsFor(false))}>
        <div className="flex min-h-0 flex-col">
          <PageSkeleton />
        </div>
      </div>
    </div>
  );
}
