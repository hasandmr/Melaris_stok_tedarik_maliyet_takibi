export default function PanelLoading() {
  return (
    <div className="animate-pulse space-y-4 p-1">
      <div className="h-8 w-48 rounded-lg bg-muted" />
      <div className="h-4 w-72 rounded bg-muted/70" />
      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <div className="h-28 rounded-2xl bg-muted/60" />
        <div className="h-28 rounded-2xl bg-muted/60" />
        <div className="h-28 rounded-2xl bg-muted/60" />
      </div>
      <div className="h-64 rounded-2xl bg-muted/50" />
    </div>
  );
}
