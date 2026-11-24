import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PATHS = ["/giris", "/kayit", "/onay-bekleniyor"];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname.includes(".")
  ) {
    return NextResponse.next();
  }

  const hasSupabase = Boolean(
    (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL) &&
      (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
        process.env.SUPABASE_ANON_KEY),
  );
  const demoMode =
    process.env.MELARIS_DEMO_MODE === "true" ||
    (!hasSupabase && process.env.MELARIS_DEMO_MODE !== "false");

  if (demoMode) {
    const session = request.cookies.get("melaris_demo_session")?.value;
    const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));

    if (!session && pathname === "/") {
      return NextResponse.redirect(new URL("/giris", request.url));
    }
    if (!session && !isPublic && pathname !== "/") {
      return NextResponse.redirect(new URL("/giris", request.url));
    }
    if (session === "pending" && !pathname.startsWith("/onay-bekleniyor") && !isPublic) {
      if (!pathname.startsWith("/onay-bekleniyor")) {
        return NextResponse.redirect(new URL("/onay-bekleniyor", request.url));
      }
    }
    if (session && session !== "pending" && (pathname === "/giris" || pathname === "/kayit")) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    if (session === "pending" && (pathname === "/giris" || pathname === "/kayit")) {
      return NextResponse.redirect(new URL("/onay-bekleniyor", request.url));
    }
    return NextResponse.next();
  }

  let response = NextResponse.next({
    request: { headers: request.headers },
  });

  const supabase = createServerClient(
    (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL)!,
    (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.SUPABASE_ANON_KEY)!,
    {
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
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  if (!user && !isPublic) {
    return NextResponse.redirect(new URL("/giris", request.url));
  }

  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("status, is_active, role")
      .eq("id", user.id)
      .maybeSingle();

    if (
      profile &&
      (profile.status !== "approved" || !profile.is_active) &&
      !pathname.startsWith("/onay-bekleniyor")
    ) {
      return NextResponse.redirect(new URL("/onay-bekleniyor", request.url));
    }

    if (
      profile?.status === "approved" &&
      profile.is_active &&
      (pathname === "/giris" || pathname === "/kayit" || pathname === "/onay-bekleniyor")
    ) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
