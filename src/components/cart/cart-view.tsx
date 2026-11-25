"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { useCart } from "@/lib/cart";
import { placeOrderAction } from "@/app/actions/orders";
import { formatMoneyTRY, formatNumberTR } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function CartView() {
  const { items, total, setQty, removeItem, clear } = useCart();
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();

  function submit() {
    startTransition(async () => {
      const res = await placeOrderAction({
        note,
        items: items.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          name: i.name,
        })),
      });
      if (res.error) toast.error(res.error);
      else {
        toast.success(res.success ?? "Sipariş alındı");
        clear();
      }
    });
  }

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
        <p className="text-muted-foreground">Sepetiniz boş.</p>
        <LinkButton href="/satin-alma" className="mt-4">
          Satın Almaya Git
        </LinkButton>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="p-3">Ürün</th>
              <th className="p-3">Tedarikçi</th>
              <th className="p-3 text-right">Birim</th>
              <th className="p-3 text-center">Adet</th>
              <th className="p-3 text-right">Tutar</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.productId} className="border-b last:border-0">
                <td className="p-3 font-medium">{i.name}</td>
                <td className="p-3 text-muted-foreground">{i.supplierName}</td>
                <td className="p-3 text-right tabular-nums">
                  {formatMoneyTRY(i.unitPrice)}
                </td>
                <td className="p-3">
                  <div className="flex items-center justify-center gap-2">
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="outline"
                      onClick={() => setQty(i.productId, i.quantity - 1)}
                    >
                      −
                    </Button>
                    <span className="w-8 text-center tabular-nums">
                      {formatNumberTR(i.quantity, 0)}
                    </span>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="outline"
                      onClick={() => setQty(i.productId, i.quantity + 1)}
                    >
                      +
                    </Button>
                  </div>
                </td>
                <td className="p-3 text-right font-medium tabular-nums">
                  {formatMoneyTRY(i.quantity * i.unitPrice)}
                </td>
                <td className="p-3 text-right">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => removeItem(i.productId)}
                  >
                    Sil
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-3 rounded-2xl border border-border bg-card p-4 md:grid-cols-[1fr_auto]">
        <div className="space-y-1.5">
          <Label htmlFor="note">Sipariş notu (isteğe bağlı)</Label>
          <Input
            id="note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Örn. depo A"
          />
        </div>
        <div className="flex flex-col items-end justify-end gap-2">
          <p className="text-sm text-muted-foreground">
            Toplam{" "}
            <span className="text-xl font-semibold text-foreground tabular-nums">
              {formatMoneyTRY(total)}
            </span>
          </p>
          <Button type="button" disabled={pending} onClick={submit}>
            {pending ? "Kaydediliyor…" : "Siparişi Onayla (Depo Girişi)"}
          </Button>
        </div>
      </div>
    </div>
  );
}
