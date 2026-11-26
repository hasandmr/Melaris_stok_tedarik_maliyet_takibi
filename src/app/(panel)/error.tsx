"use client";

export default function PanelError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-md space-y-4 py-16 text-center">
      <h1 className="text-xl font-semibold">Bir hata oluştu</h1>
      <p className="text-sm text-muted-foreground">
        Bu sayfa yüklenirken sorun çıktı. Verileriniz kaybolmadı; tekrar
        deneyebilirsiniz.
      </p>
      {error?.digest && (
        <p className="text-xs text-muted-foreground">Kod: {error.digest}</p>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-lg bg-[var(--melaris-brand)] px-4 py-2 text-sm text-white"
        >
          Yeniden dene
        </button>
        <a
          href="/dashboard"
          className="rounded-lg border border-border bg-card px-4 py-2 text-sm"
        >
          Panele dön
        </a>
      </div>
    </div>
  );
}
