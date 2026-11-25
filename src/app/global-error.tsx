"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="tr">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          padding: 48,
          textAlign: "center",
        }}
      >
        <h1 style={{ fontSize: 20, marginBottom: 8 }}>Bir hata oluştu</h1>
        <p style={{ color: "#666", marginBottom: 16 }}>
          Sayfa yüklenirken sunucu hatası alındı.
          {error?.digest ? ` Kod: ${error.digest}` : ""}
        </p>
        <button
          type="button"
          onClick={() => reset()}
          style={{
            padding: "8px 16px",
            borderRadius: 8,
            border: "1px solid #ccc",
            background: "#84903C",
            color: "#fff",
            cursor: "pointer",
          }}
        >
          Yeniden dene
        </button>
      </body>
    </html>
  );
}
