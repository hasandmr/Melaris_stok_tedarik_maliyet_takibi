import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PATHS = ["/giris", "/kayit", "/onay-bekleniyor"];

export async function middleware(request: NextRequest) {
  try {
    const { pathname } = request.nextUrl;
    const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));

    const supabaseUrl =
      process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
    const supabaseAnon =
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnon) {
      if (!isPublic && pathname !== "/") {
        return NextResponse.redirect(new URL("/giris", request.url));
      }
      if (pathname === "/") {
        return NextResponse.redirect(new URL("/giris", request.url));
      }
      return NextResponse.next();
    }

    let response = NextResponse.next({
      request: { headers: request.headers },
    });

    const supabase = createServerClient(supabaseUrl, supabaseAnon, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          response = NextResponse.next({
            request: { headers: request.headers },
          });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    });

    // JWT doğrulama (getUser); hata olursa oturumsuz say
    let user: { id: string } | null = null;
    try {
      const { data } = await supabase.auth.getUser();
      user = data.user;
    } catch {
      user = null;
    }

    if (!user && !isPublic) {
      return NextResponse.redirect(new URL("/giris", request.url));
    }

    if (user && isPublic) {
      try {
        const { data: profile } = await supabase
          .from("profiles")
          .select("status, is_active")
          .eq("id", user.id)
          .maybeSingle();

        if (
          profile &&
          (profile.status !== "approved" || !profile.is_active) &&
          !pathname.startsWith("/onay-bekleniyor")
        ) {
          return NextResponse.redirect(
            new URL("/onay-bekleniyor", request.url),
          );
        }

        if (
          profile?.status === "approved" &&
          profile.is_active &&
          (pathname === "/giris" ||
            pathname === "/kayit" ||
            pathname === "/onay-bekleniyor")
        ) {
          return NextResponse.redirect(new URL("/dashboard", request.url));
        }
      } catch {
        /* profil okunamazsa public sayfayı göster */
      }
    }

    return response;
  } catch {
    return NextResponse.next();
  }
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|txt|xml|woff2?)$).*)",
  ],
};
