export function EmptyCard({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <div data-slot="empty-card" className="flex flex-col items-center gap-1 rounded-lg border border-dashed px-4 py-8 text-center wrap-anywhere">
      <p className="text-sm font-medium">{title}</p>
      <p className="max-w-sm text-sm text-muted-foreground">{text}</p>
      {children ? <div className="mt-3 flex flex-wrap justify-center gap-2">{children}</div> : null}
    </div>
  );
}
