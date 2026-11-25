"use client";

import { useRouter } from "next/navigation";
import * as XLSX from "xlsx";
import type { Supplier } from "@/types/database";
import type { ProductWithSupplier } from "@/lib/products";
import { formatMoneyTRY, formatNumberTR } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export function StockDownloadPanel({
  products,
  suppliers,
  initialSupplierId,
}: {
  products: ProductWithSupplier[];
  suppliers: Supplier[];
  initialSupplierId: string;
}) {
  const router = useRouter();

  function onSupplierChange(id: string) {
    const q = id ? `?supplier=${id}` : "";
    router.push(`/stok-indirme${q}`);
  }

  function download() {
    const rows = [
      [
        "Tedarikçi",
        "Kalite",
        "Stok Kodu",
        "Ebat",
        "m²",
        "Birim ₺/m²",
        "Total Fiyat",
        "Stok",
      ],
      ...products.map((p) => [
        p.suppliers?.name ?? "",
        p.quality_name ?? "",
        p.name,
        p.size_label ?? "",
        p.area_m2 ?? "",
        p.unit_price_per_m2 ?? "",
        p.purchase_price,
        p.stock_qty,
      ]),
    ];
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, "Stok");
    XLSX.writeFile(wb, `melaris-stok-${Date.now()}.xlsx`);
  }

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="supplier">Tedarikçi</Label>
          <select
            id="supplier"
            className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm"
            value={initialSupplierId}
            onChange={(e) => onSupplierChange(e.target.value)}
          >
            <option value="">Tümü</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <Button type="button" onClick={download}>
          Excel İndir ({products.length} ürün)
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        Önizleme: {products.slice(0, 3).map((p) => p.name).join(", ") || "—"}
        {products.length > 3 ? "…" : ""} · Toplam stok değeri yaklaşık{" "}
        {formatMoneyTRY(
          products.reduce(
            (s, p) => s + Number(p.stock_qty) * Number(p.purchase_price),
            0,
          ),
        )}{" "}
        · {formatNumberTR(
          products.reduce((s, p) => s + Number(p.stock_qty), 0),
          3,
        )}{" "}
        adet
      </p>
    </div>
  );
}
