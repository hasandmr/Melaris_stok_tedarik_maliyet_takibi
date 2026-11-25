"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function PanelError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("panel error", error?.digest ?? error?.message);
  }, [error]);

  return (
    <div className="mx-auto max-w-md space-y-4 py-16 text-center">
      <h1 className="text-xl font-semibold tracking-tight">
        Sayfa yüklenemedi
      </h1>
      <p className="text-sm text-muted-foreground">
        Geçici bir sunucu hatası oluştu. Yenileyin veya panele dönün.
      </p>
      {error?.digest ? (
        <p className="font-mono text-xs text-muted-foreground">
          Kod: {error.digest}
        </p>
      ) : null}
      <div className="flex justify-center gap-2">
        <Button type="button" onClick={() => reset()}>
          Yeniden dene
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            window.location.href = "/dashboard";
          }}
        >
          Panele dön
        </Button>
      </div>
    </div>
  );
}
