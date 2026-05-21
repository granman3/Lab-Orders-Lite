// Same table-skeleton shape as patients, sized to the 6-column test catalog.
export default function TestsLoading() {
  const cols = 6;
  const rows = 5;
  return (
    <div className="animate-pulse">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-border/70 pb-6 mb-8">
        <div className="space-y-2">
          <div className="h-10 w-48 rounded bg-muted" />
          <div className="h-4 w-96 max-w-full rounded bg-muted" />
        </div>
        <div className="h-10 w-32 rounded-md bg-muted" />
      </div>

      <div className="rounded-lg border overflow-hidden">
        <div className="flex border-b border-border/60 bg-muted/40 px-4 py-3">
          {Array.from({ length: cols }).map((_, i) => (
            <div key={i} className="flex-1 h-3 mr-4 last:mr-0 rounded bg-muted" />
          ))}
        </div>
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="flex border-b border-border/60 last:border-b-0 px-4 py-4">
            {Array.from({ length: cols }).map((_, c) => (
              <div key={c} className="flex-1 h-4 mr-4 last:mr-0 rounded bg-muted" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
