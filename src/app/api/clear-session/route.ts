import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";

function clearCookies(request: Request, res: NextResponse) {
  const cookieHeader = request.headers.get("cookie") ?? "";
  const names = cookieHeader
    .split(";")
    .map((c) => c.trim().split("=")[0])
    .filter((n) => n && (n.startsWith("sb-") || n.includes("supabase")));

  for (const name of names) {
    res.cookies.set(name, "", { path: "/", maxAge: 0 });
  }
}

async function clearAndRedirect(request: Request) {
  // Mümkünse Supabase oturumunu kapat; başarısız olsa da çerezleri sil
  if (isSupabaseConfigured()) {
    try {
      const { createClient } = await import("@/lib/supabase/server");
      const supabase = await createClient();
      await supabase.auth.signOut();
    } catch {
      /* çerez temizliği yine yapılır */
    }
  }

  const url = new URL("/giris", request.url);
  const res = NextResponse.redirect(url, 303);
  clearCookies(request, res);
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

/** Çıkış / oturum temizle — Route Handler (Server Action RSC / E80 yok). */
export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return clearAndRedirect(request);
}

/** Hata ekranı “Oturumu temizle” linki ve eski bağlantılar. */
export async function GET(request: Request) {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return clearAndRedirect(request);
}
