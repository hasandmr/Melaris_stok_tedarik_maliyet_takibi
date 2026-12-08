"use client";

import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { useCart } from "@/lib/cart";
import { normalizeCustomerName } from "@/lib/customer-name";
import { runMutation } from "@/lib/client-mutation";
import { formatMoneyTRY, formatNumberTR } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

export function CartDrawer() {
  const {
    items,
    total,
    open,
    setOpen,
    setQty,
    setCustomerName,
    removeItem,
    clear,
    count,
  } = useCart();
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();
  /** Başarılı olana kadar aynı anahtar — bağlantı hatasında yeniden deneme çift kayıt yapmaz */
  const idempotencyRef = useRef<string | null>(null);

  function submit() {
    const missing = items.find(
      (i) => !normalizeCustomerName(i.customerName),
    );
    if (missing) {
      toast.error(`“${missing.name}” için ad soyad girin.`);
      return;
    }
    if (!idempotencyRef.current) {
      idempotencyRef.current =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `k-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }
    const idempotencyKey = idempotencyRef.current;
    startTransition(async () => {
      const data = await runMutation(
        "placeOrder",
        {
          note,
          idempotencyKey,
          items: items.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            name: i.name,
            customerName: normalizeCustomerName(i.customerName),
          })),
        },
        { timeoutMs: 180_000 },
      );
      if (data.error) {
        toast.error(data.error);
        // Anahtarı koru — tekrar Onayla çift yazmaz
        return;
      }
      toast.success(data.success ?? "Sipariş alındı");
      idempotencyRef.current = null;
      clear();
      setNote("");
      setOpen(false);
    });
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent
        side="right"
        className="w-full gap-0 p-0 sm:max-w-md"
        showCloseButton
      >
        <SheetHeader className="border-b border-border">
          <SheetTitle>Sepetim</SheetTitle>
          <SheetDescription>
            {count === 0
              ? "Sepetiniz boş"
              : `${count} adet · ${formatMoneyTRY(total)}`}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-4">
          {items.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Ürün eklemek için satın almadan “Ekle”ye basın.
            </p>
          ) : (
            <ul className="space-y-3">
              {items.map((i) => (
                <li
                  key={i.lineId}
                  className="rounded-xl border border-border bg-card p-3"
                >
                  <p className="text-sm font-medium leading-snug">{i.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {i.supplierName} · {formatMoneyTRY(i.unitPrice)}
                  </p>
                  <div className="mt-2 space-y-1.5">
                    <Label
                      htmlFor={`cust-${i.lineId}`}
                      className="text-xs text-muted-foreground"
                    >
                      Ad soyad (kim adına)
                    </Label>
                    <Input
                      id={`cust-${i.lineId}`}
                      value={i.customerName}
                      onChange={(e) =>
                        setCustomerName(i.lineId, e.target.value)
                      }
                      placeholder="Örn. Ayşe Yılmaz"
                      className="h-8"
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="outline"
                        onClick={() => setQty(i.lineId, i.quantity - 1)}
                      >
                        −
                      </Button>
                      <span className="min-w-8 text-center text-sm tabular-nums">
                        {formatNumberTR(i.quantity, 0)}
                      </span>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="outline"
                        onClick={() => setQty(i.lineId, i.quantity + 1)}
                      >
                        +
                      </Button>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold tabular-nums">
                        {formatMoneyTRY(i.quantity * i.unitPrice)}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => removeItem(i.lineId)}
                      >
                        Sil
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <SheetFooter className="border-t border-border">
            <div className="w-full space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="cart-note">Sipariş notu</Label>
                <Input
                  id="cart-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Örn. depo A"
                />
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Toplam</span>
                <span className="text-lg font-semibold tabular-nums">
                  {formatMoneyTRY(total)}
                </span>
              </div>
              <Button
                type="button"
                className="w-full"
                disabled={pending}
                onClick={submit}
              >
                {pending ? "Kaydediliyor…" : "Siparişi Onayla (Depo Girişi)"}
              </Button>
            </div>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
