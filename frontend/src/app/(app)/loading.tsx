export default function Loading() { // Shared loading state during page navigation.
  return (
    <div role="status" aria-label="Loading" className="animate-pulse space-y-4">
      <div className="h-8 w-48 rounded-lg bg-[var(--border)]" />
      <div className="grid gap-4 sm:grid-cols-3">
        {[1, 2, 3].map((key) => <div key={key} className="card h-28" />)}
      </div>
      <div className="card h-64" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
