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
          background: "#f7f6f2",
        }}
      >
        <h1 style={{ fontSize: 20, marginBottom: 8 }}>Bir hata oluştu</h1>
        <p style={{ color: "#666", marginBottom: 8 }}>
          Sayfa yüklenirken sunucu hatası alındı.
        </p>
        {error?.digest ? (
          <p style={{ color: "#999", fontSize: 12, marginBottom: 16 }}>
            Kod: {error.digest}
          </p>
        ) : null}
        <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
          <button
            type="button"
            onClick={() => reset()}
            style={{
              padding: "8px 16px",
              borderRadius: 8,
              border: "none",
              background: "#84903C",
              color: "#fff",
              cursor: "pointer",
            }}
          >
            Yeniden dene
          </button>
          <a
            href="/api/clear-session"
            style={{
              padding: "8px 16px",
              borderRadius: 8,
              border: "1px solid #ccc",
              background: "#fff",
              color: "#333",
              textDecoration: "none",
            }}
          >
            Oturumu temizle
          </a>
        </div>
      </body>
    </html>
  );
}
