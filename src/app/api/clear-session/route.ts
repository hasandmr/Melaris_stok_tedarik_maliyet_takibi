import { NextResponse } from "next/server";

/** Bozuk oturum çerezlerini temizleyip girişe yönlendirir. */
export async function GET(request: Request) {
  const url = new URL("/giris", request.url);
  const res = NextResponse.redirect(url);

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
