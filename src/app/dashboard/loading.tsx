/** Shown instantly while the dashboard loads. */
export default function DashboardLoading() {
  return (
    <div className="min-h-screen" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading your trips…</span>
      <div className="h-16 border-b border-border bg-card" />
      <div className="container flex flex-col gap-8 py-8">
        <div className="skeleton h-40 rounded-2xl" />
        <div className="grid gap-4 sm:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="skeleton h-24" />
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="skeleton h-60" />
          ))}
        </div>
      </div>
    </div>
  );
}
