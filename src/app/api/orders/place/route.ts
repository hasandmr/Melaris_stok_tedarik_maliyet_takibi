import { NextResponse } from "next/server";
import { placeOrderAction } from "@/app/actions/orders";

/** Sepet onayı — Route Handler (Server Action RSC yenilemesi / E80 yok). */
export async function POST(request: Request) {
  try {
    const site = request.headers.get("sec-fetch-site");
    if (site === "cross-site") {
      return NextResponse.json({ error: "Geçersiz istek kaynağı." }, { status: 403 });
    }

    const body = await request.json();
    const result = await placeOrderAction({
      note: body?.note ?? null,
      idempotencyKey: body?.idempotencyKey ?? null,
      items: Array.isArray(body?.items) ? body.items : [],
    });

    if (result.error) {
      return NextResponse.json(result, { status: 400 });
    }
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof Error
            ? e.message
            : "Sipariş kaydedilirken beklenmeyen hata.",
      },
      { status: 500 },
    );
  }
}
