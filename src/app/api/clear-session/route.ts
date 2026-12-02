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
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

/** Çıkış — yalnızca aynı kaynaktan POST (logout CSRF yok). */
export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return clearAndRedirect(request);
}

/**
 * GET ile oturum kapatılmaz — üçüncü taraf linkle çıkış zorlamasını önler.
 * Yalnızca giriş sayfasına yönlendirir.
 */
export async function GET(request: Request) {
  return NextResponse.redirect(new URL("/giris", request.url), 303);
}
