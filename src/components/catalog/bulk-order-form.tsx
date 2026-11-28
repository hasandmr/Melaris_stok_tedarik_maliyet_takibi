"use client";

import { useState } from "react";
import { toast } from "sonner";
import type { ProductWithSupplier } from "@/lib/products";
import { useCart } from "@/lib/cart";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function BulkOrderForm({
  products,
}: {
  products: ProductWithSupplier[];
}) {
  const { addItem } = useCart();
  const [text, setText] = useState("");
  const byName = new Map(
    products.map((p) => [p.name.trim().toLowerCase(), p]),
  );

  function apply() {
    const lines = text
      .split(/\n|;/)
      .map((l) => l.trim())
      .filter(Boolean);
    let ok = 0;
    let miss = 0;
    for (const line of lines) {
      const parts = line.split(/[,\t ]+/).filter(Boolean);
      if (parts.length < 2) {
        miss += 1;
        continue;
      }
      const qty = Number(parts[parts.length - 1].replace(",", "."));
      const code = parts.slice(0, -1).join(" ").toLowerCase();
      const product = byName.get(code);
      if (!product || !Number.isFinite(qty) || qty <= 0) {
        miss += 1;
        continue;
      }
      addItem(
        {
          productId: product.id,
          name: product.name,
          supplierId: product.supplier_id,
          supplierName: product.suppliers?.name ?? "—",
          unitPrice: Number(product.purchase_price) || 0,
          areaM2: product.area_m2 != null ? Number(product.area_m2) : null,
          customerName: "",
        },
        qty,
      );
      ok += 1;
    }
    if (ok) {
      toast.success(
        `${ok} satır sepete eklendi — her kalem için sepette ad soyad girin`,
      );
    }
    if (miss) toast.error(`${miss} satır eşleşmedi / hatalı`);
  }

  return (
    <div className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="space-y-1.5">
        <Label htmlFor="bulk">Satırlar (stok_kodu adet)</Label>
        <Textarea
          id="bulk"
          rows={10}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"Bonnie_Geo_Bej_100x150 2\nLoom_7109A_100x200 1"}
        />
        <p className="text-xs text-muted-foreground">
          Ad soyad sepete eklendikten sonra her satırda doldurulur.
        </p>
      </div>
      <Button type="button" onClick={apply}>
        Sepete Ekle
      </Button>
    </div>
  );
}
