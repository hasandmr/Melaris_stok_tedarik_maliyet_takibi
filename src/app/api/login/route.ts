import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerClient } from "@supabase/ssr";
import { isSupabaseConfigured } from "@/lib/env";
import { allowRateLimitAsync } from "@/lib/rate-limit";

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

function redirectWithError(request: Request, message: string) {
  const url = new URL("/giris", request.url);
  url.searchParams.set("hata", message);
  return NextResponse.redirect(url, 303);
}

/** CSRF: yalnızca açık cross-site istekleri reddet (Cursor proxy Origin’i bozabiliyor). */
function isAllowedRequest(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site === "cross-site") return false;
  return true;
}

export async function POST(request: Request) {
  try {
    if (!isAllowedRequest(request)) {
      return redirectWithError(request, "Geçersiz istek kaynağı.");
    }

    if (!isSupabaseConfigured()) {
      return redirectWithError(
        request,
        "Kimlik doğrulama yapılandırması eksik.",
      );
    }

    const form = await request.formData();
    const parsed = schema.safeParse({
      email: form.get("email"),
      password: form.get("password"),
    });
    if (!parsed.success) {
      return redirectWithError(request, "Geçerli e-posta ve şifre girin.");
    }

    const email = parsed.data.email.trim().toLowerCase();
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip")?.trim() ||
      "unknown";
    if (!(await allowRateLimitAsync(`login:${email}:${ip}`, 8, 15 * 60_000))) {
      return redirectWithError(
        request,
        "Çok fazla deneme. 15 dakika sonra tekrar deneyin.",
      );
    }

    const supabaseUrl =
      process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL!;
    const supabaseAnon =
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.SUPABASE_ANON_KEY!;

    const pendingCookies: Array<{
      name: string;
      value: string;
      options?: Record<string, unknown>;
    }> = [];

    const supabase = createServerClient(supabaseUrl, supabaseAnon, {
      cookies: {
        getAll() {
          const header = request.headers.get("cookie") ?? "";
          return header
            .split(";")
            .map((c) => c.trim())
            .filter(Boolean)
            .map((c) => {
              const i = c.indexOf("=");
              return {
                name: i === -1 ? c : c.slice(0, i),
                value: i === -1 ? "" : c.slice(i + 1),
              };
            });
        },
        setAll(cookiesToSet) {
          pendingCookies.push(...cookiesToSet);
        },
      },
    });

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password: parsed.data.password,
    });
    if (error) {
      return redirectWithError(request, "E-posta veya şifre hatalı.");
    }

    const res = NextResponse.redirect(new URL("/dashboard", request.url), 303);
    for (const c of pendingCookies) {
      res.cookies.set(c.name, c.value, c.options as never);
    }
    return res;
  } catch {
    return redirectWithError(
      request,
      "Giriş sırasında bir hata oluştu. Tekrar deneyin.",
    );
  }
}
