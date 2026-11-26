import { NextResponse } from "next/server";
import { setStockTrackingQtyAction } from "@/app/actions/stock-tracking";

/** Stok adet ± — Route Handler (RSC yenilemesi / E80 yok). */
export async function POST(request: Request) {
  try {
    const site = request.headers.get("sec-fetch-site");
    if (site === "cross-site") {
      return NextResponse.json({ error: "Geçersiz istek kaynağı." }, { status: 403 });
    }

    const body = await request.json();
    const result = await setStockTrackingQtyAction({
      id: String(body?.id ?? ""),
      quantity: Number(body?.quantity),
    });

    if (result.error) {
      return NextResponse.json(result, { status: 400 });
    }
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof Error ? e.message : "Adet güncellenirken hata.",
      },
      { status: 500 },
    );
  }
}
