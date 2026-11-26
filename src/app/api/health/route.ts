import { NextResponse } from "next/server";

/** Sade canlılık kontrolü — yapılandırma sızdırmaz. */
export async function GET() {
  return NextResponse.json({ ok: true });
}
