"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const detail = [
    error?.name,
    error?.message,
    error?.digest ? `digest=${error.digest}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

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
        <p
          style={{
            color: "#444",
            fontSize: 12,
            marginBottom: 16,
            wordBreak: "break-word",
            maxWidth: 480,
            marginInline: "auto",
          }}
        >
          {detail || "Bilinmeyen hata"}
        </p>
        <div
          style={{
            display: "flex",
            gap: 8,
            justifyContent: "center",
            flexWrap: "wrap",
          }}
        >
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
          <form action="/api/clear-session" method="post" style={{ margin: 0 }}>
            <button
              type="submit"
              style={{
                padding: "8px 16px",
                borderRadius: 8,
                border: "1px solid #ccc",
                background: "#fff",
                color: "#333",
                cursor: "pointer",
              }}
            >
              Oturumu temizle
            </button>
          </form>
          <a
            href="/giris"
            style={{
              padding: "8px 16px",
              borderRadius: 8,
              border: "1px solid #ccc",
              background: "#fff",
              color: "#333",
              textDecoration: "none",
            }}
          >
            Giriş sayfası
          </a>
        </div>
      </body>
    </html>
  );
}
