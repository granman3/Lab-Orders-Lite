// Skeleton for the kanban — four columns matching DRAFT / SUBMITTED /
// COMPLETED / CANCELLED, two-to-three placeholder cards each.
export default function OrdersLoading() {
  const columnSizes = [3, 2, 3, 2];

  return (
    <div className="animate-pulse">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-border/70 pb-6 mb-8">
        <div className="space-y-2">
          <div className="h-3 w-16 rounded bg-muted" />
          <div className="h-10 w-48 rounded bg-muted" />
          <div className="h-4 w-80 max-w-full rounded bg-muted" />
        </div>
        <div className="h-10 w-32 rounded-md bg-muted" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {columnSizes.map((count, ci) => (
          <div key={ci} className="rounded-lg border border-border/60 bg-muted/30 p-3 space-y-3">
            <div className="flex items-center justify-between mb-1">
              <div className="h-4 w-20 rounded bg-muted" />
              <div className="h-4 w-6 rounded bg-muted" />
            </div>
            {Array.from({ length: count }).map((_, i) => (
              <div key={i} className="rounded-md border border-border/60 bg-card p-3 space-y-2 shadow-card">
                <div className="flex items-center justify-between">
                  <div className="h-4 w-32 rounded bg-muted" />
                  <div className="h-5 w-16 rounded-full bg-muted" />
                </div>
                <div className="h-3 w-24 rounded bg-muted" />
                <div className="flex items-center justify-between">
                  <div className="h-3 w-16 rounded bg-muted" />
                  <div className="h-3 w-12 rounded bg-muted" />
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
