import { NextResponse } from "next/server";

function clearAndRedirect(request: Request) {
  const url = new URL("/giris", request.url);
  const res = NextResponse.redirect(url, 303);

  const cookieHeader = request.headers.get("cookie") ?? "";
  const names = cookieHeader
    .split(";")
    .map((c) => c.trim().split("=")[0])
    .filter((n) => n && (n.startsWith("sb-") || n.includes("supabase")));

  for (const name of names) {
    res.cookies.set(name, "", { path: "/", maxAge: 0 });
  }
  return res;
}

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true; // navigasyon (üst çubuk / yer imi)
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

/** Yalnızca aynı kaynaktan POST — CSRF için GET kaldırıldı. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return clearAndRedirect(request);
}

/** Eski bağlantılar için: form olmadan da temizlesin ama aynı site şart. */
export async function GET(request: Request) {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return clearAndRedirect(request);
}
