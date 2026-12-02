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

/** Proxy arkasında doğru genel URL (Cursor apps.grok.bot vb.). */
function publicOrigin(request: Request): string {
  const forwardedHost = request.headers.get("x-forwarded-host");
  const host = forwardedHost ?? request.headers.get("host");
  const proto =
    request.headers.get("x-forwarded-proto") ??
    (host?.includes("localhost") || host?.startsWith("127.")
      ? "http"
      : "https");
  if (host) return `${proto}://${host.split(",")[0]!.trim()}`;
  return new URL(request.url).origin;
}

async function clearAndRedirect(request: Request) {
  if (isSupabaseConfigured()) {
    try {
      const { createClient } = await import("@/lib/supabase/server");
      const supabase = await createClient();
      await supabase.auth.signOut();
    } catch {
      /* çerez temizliği yine yapılır */
    }
  }

  const url = new URL("/giris", publicOrigin(request));
  const res = NextResponse.redirect(url, 303);
  clearCookies(request, res);
  return res;
}

/**
 * Form POST çıkışı: Origin ile request.url proxy’de uyuşmayabilir.
 * Host / Sec-Fetch-Site ile aynı site doğrulanır.
 */
function allowLogoutPost(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site === "cross-site") return false;
  if (site === "same-origin" || site === "same-site" || site === "none") {
    return true;
  }

  const origin = request.headers.get("origin");
  if (!origin) return true;

  try {
    const originHost = new URL(origin).host;
    const forwardedHost = request.headers.get("x-forwarded-host");
    const host = (forwardedHost ?? request.headers.get("host") ?? "")
      .split(",")[0]!
      .trim();
    if (host && originHost === host) return true;
    // host:port karşılaştırması
    if (host && originHost === host.split(":")[0]) return true;
  } catch {
    return false;
  }
  return false;
}

/** Çıkış — aynı siteden POST. */
export async function POST(request: Request) {
  if (!allowLogoutPost(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return clearAndRedirect(request);
}

/**
 * GET ile oturum kapatılmaz — üçüncü taraf linkle çıkış zorlamasını önler.
 * Yalnızca giriş sayfasına yönlendirir.
 */
export async function GET(request: Request) {
  return NextResponse.redirect(new URL("/giris", publicOrigin(request)), 303);
}
