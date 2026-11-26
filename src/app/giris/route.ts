import { NextResponse } from "next/server";

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function page(error?: string) {
  const safe = error ? escapeHtml(error).slice(0, 300) : "";
  const err = safe
    ? `<p style="color:#b91c1c;background:#fef2f2;border:1px solid #fecaca;padding:10px 12px;border-radius:8px;margin:0 0 16px;font-size:14px">${safe}</p>`
    : "";
  const html = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>Giriş — Melaris Halı</title>
  <style>
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f7f6f2;font-family:system-ui,sans-serif;color:#1a1a1a}
    .wrap{width:100%;max-width:28rem;padding:1.5rem}
    .brand{text-align:center;margin-bottom:1.5rem}
    .brand img{height:3.5rem;width:auto}
    .brand p{margin:.5rem 0 0;color:#666;font-size:.875rem}
    .card{background:#fff;border:1px solid #e5e5e5;border-radius:12px;padding:1.5rem}
    h1{margin:0 0 .25rem;font-size:1.25rem}
    .sub{margin:0 0 1.25rem;color:#666;font-size:.875rem}
    label{display:block;font-size:.875rem;margin:0 0 .35rem}
    input{width:100%;box-sizing:border-box;padding:.6rem .75rem;border:1px solid #d4d4d4;border-radius:8px;font-size:1rem;margin-bottom:1rem}
    button{width:100%;padding:.7rem 1rem;border:0;border-radius:8px;background:#84903C;color:#fff;font-size:.95rem;font-weight:600;cursor:pointer}
    button:hover{filter:brightness(.95)}
    .foot{text-align:center;margin-top:1rem;font-size:.875rem;color:#666}
    .foot a{color:#84903C}
  </style>
</head>
<body>
  <div class="wrap">
    <div class="brand">
      <img src="/melaris-logo.png" alt="Melaris Halı" width="220" height="72"/>
      <p>Tedarik, depo, stok ve maliyet yönetimi</p>
    </div>
    <div class="card">
      <h1>Giriş</h1>
      <p class="sub">Melaris yönetim paneline hoş geldiniz.</p>
      ${err}
      <form method="POST" action="/api/login">
        <label for="email">E-posta</label>
        <input id="email" name="email" type="email" autocomplete="email" required/>
        <label for="password">Şifre</label>
        <input id="password" name="password" type="password" autocomplete="current-password" minlength="8" required/>
        <button type="submit">Giriş yap</button>
      </form>
      <p class="foot">Hesabınız yok mu? <a href="/kayit">Kayıt olun</a></p>
    </div>
  </div>
</body>
</html>`;
  return new NextResponse(html, {
    status: error ? 401 : 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const err = url.searchParams.get("hata");
  return page(err ? decodeURIComponent(err) : undefined);
}
