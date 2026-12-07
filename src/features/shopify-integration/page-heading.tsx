export function PageHeading({ title, action }: { title: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <h2 tabIndex={-1} className="flex min-h-10 min-w-0 items-center text-xl font-semibold outline-none">
        {title}
      </h2>
      {action}
    </div>
  );
}
