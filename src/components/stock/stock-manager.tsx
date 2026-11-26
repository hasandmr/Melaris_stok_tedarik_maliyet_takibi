"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import type { ProductWithSupplier } from "@/lib/products";
import type { Supplier } from "@/types/database";
import {
  ADMIN_STOCK_TYPES,
  STOCK_TYPE_LABELS,
  USER_STOCK_TYPES,
  type StockMovementType,
} from "@/types/database";
import type { StockMovementRow } from "@/lib/stock-queries";
import { runMutation } from "@/lib/client-mutation";
import { displayNote } from "@/lib/stock";
import { formatDateTimeTR, formatMoneyTRY, formatNumberTR } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function StockManager({
  products,
  suppliers,
  movements,
  isAdminUser,
  initialQuery,
  initialSupplierId,
  initialType,
}: {
  products: ProductWithSupplier[];
  suppliers: Supplier[];
  movements: StockMovementRow[];
  isAdminUser: boolean;
  initialQuery: string;
  initialSupplierId: string;
  initialType: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [productId, setProductId] = useState("");
  const [movementType, setMovementType] = useState<StockMovementType>("in");
  const [revPending, startRev] = useTransition();

  const types = isAdminUser ? ADMIN_STOCK_TYPES.filter((t) => t !== "reversal") : USER_STOCK_TYPES;

  const selected = useMemo(
    () => products.find((p) => p.id === productId),
    [products, productId],
  );

  const reversedIds = useMemo(() => {
    const set = new Set<string>();
    for (const m of movements) {
      if (m.movement_type === "reversal" && m.reverses_movement_id) {
        set.add(m.reverses_movement_id);
      }
    }
    return set;
  }, [movements]);

  function applyFilters(formData: FormData) {
    const params = new URLSearchParams(searchParams.toString());
    const q = String(formData.get("q") || "").trim();
    const supplier = String(formData.get("supplier_id") || "");
    const type = String(formData.get("type") || "");
    if (q) params.set("q", q);
    else params.delete("q");
    if (supplier) params.set("supplier", supplier);
    else params.delete("supplier");
    if (type) params.set("type", type);
    else params.delete("type");
    router.push(`/stok?${params.toString()}`);
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-4">
        <h2 className="mb-3 text-sm font-medium">Yeni stok hareketi</h2>
        {formError && (
          <Alert variant="destructive" className="mb-3">
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        )}
        {formSuccess && (
          <Alert className="mb-3">
            <AlertDescription>{formSuccess}</AlertDescription>
          </Alert>
        )}
        <form
          className="grid gap-3 md:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const args: Record<string, string> = {};
            fd.forEach((v, k) => {
              args[k] = String(v);
            });
            setFormError(null);
            setFormSuccess(null);
            startTransition(async () => {
              const res = await runMutation("createStockMovement", args);
              if (res.error) {
                setFormError(res.error);
                toast.error(res.error);
                return;
              }
              setFormSuccess(res.success ?? "Kaydedildi");
              toast.success(res.success ?? "Kaydedildi");
              window.location.reload();
            });
          }}
        >
          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="product_id">Ürün</Label>
            <select
              id="product_id"
              name="product_id"
              required
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
            >
              <option value="" disabled>
                Ürün seçin
              </option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · stok {formatNumberTR(Number(p.stock_qty), 3)} ·{" "}
                  {p.suppliers?.name ?? ""}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="movement_type">Hareket türü</Label>
            <select
              id="movement_type"
              name="movement_type"
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
              value={movementType}
              onChange={(e) =>
                setMovementType(e.target.value as StockMovementType)
              }
            >
              {types.map((t) => (
                <option key={t} value={t}>
                  {STOCK_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>
          {movementType === "adjustment" && (
            <div className="space-y-1.5">
              <Label htmlFor="adjustment_sign">Düzeltme yönü</Label>
              <select
                id="adjustment_sign"
                name="adjustment_sign"
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
                defaultValue="1"
              >
                <option value="1">Stok artır</option>
                <option value="-1">Stok azalt</option>
              </select>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="quantity">Miktar</Label>
            <Input
              id="quantity"
              name="quantity"
              type="number"
              min="0.001"
              step="0.001"
              required
              defaultValue="1"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="unit_price">Birim fiyat (₺ / adet)</Label>
            <Input
              id="unit_price"
              name="unit_price"
              type="number"
              min="0"
              step="0.01"
              required
              key={selected?.id ?? "none"}
              defaultValue={selected ? Number(selected.purchase_price) : ""}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="moved_at">İşlem tarihi</Label>
            <Input
              id="moved_at"
              name="moved_at"
              type="datetime-local"
              defaultValue={new Date().toISOString().slice(0, 16)}
            />
          </div>
          <div className="space-y-1.5 md:col-span-3">
            <Label htmlFor="note">Açıklama / not</Label>
            <Textarea id="note" name="note" rows={2} />
          </div>
          <div className="md:col-span-3">
            <Button type="submit" disabled={pending || !productId}>
              {pending ? "Kaydediliyor…" : "Hareketi kaydet"}
            </Button>
            <p className="mt-2 text-xs text-muted-foreground">
              Negatif stoka düşüren çıkışlar reddedilir. Düzeltme için silme
              yerine ters kayıt kullanın.
            </p>
          </div>
        </form>
      </div>

      <form
        className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-end"
        action={applyFilters}
      >
        <div className="flex-1 space-y-1.5">
          <Label htmlFor="q">Ürün ara</Label>
          <Input id="q" name="q" defaultValue={initialQuery} />
        </div>
        <div className="space-y-1.5 sm:w-48">
          <Label htmlFor="supplier_id">Tedarikçi</Label>
          <select
            id="supplier_id"
            name="supplier_id"
            defaultValue={initialSupplierId}
            className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
          >
            <option value="">Tümü</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5 sm:w-48">
          <Label htmlFor="type">Tür</Label>
          <select
            id="type"
            name="type"
            defaultValue={initialType}
            className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
          >
            <option value="">Tümü</option>
            {Object.entries(STOCK_TYPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" variant="outline">
          Filtrele
        </Button>
      </form>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tarih</TableHead>
              <TableHead>Tür</TableHead>
              <TableHead>Ürün</TableHead>
              <TableHead>Tedarikçi</TableHead>
              <TableHead className="text-right">Miktar</TableHead>
              <TableHead className="text-right">Tutar</TableHead>
              <TableHead>Kullanıcı</TableHead>
              <TableHead>Not</TableHead>
              {isAdminUser && <TableHead className="text-right">İşlem</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {movements.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-muted-foreground">
                  Henüz stok hareketi yok.
                </TableCell>
              </TableRow>
            ) : (
              movements.map((m) => {
                const alreadyReversed = reversedIds.has(m.id);
                const isReversal = m.movement_type === "reversal";
                return (
                  <TableRow key={m.id}>
                    <TableCell className="whitespace-nowrap text-xs">
                      {formatDateTimeTR(m.moved_at)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {STOCK_TYPE_LABELS[m.movement_type]}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-[200px]">
                      <div className="truncate font-medium" title={m.product_name_snapshot}>
                        {m.product_name_snapshot}
                      </div>
                    </TableCell>
                    <TableCell>{m.suppliers?.name ?? "—"}</TableCell>
                    <TableCell className="text-right">
                      {formatNumberTR(Number(m.quantity), 3)}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatMoneyTRY(Number(m.total_amount))}
                    </TableCell>
                    <TableCell className="text-xs">
                      {m.profiles?.full_name ?? "—"}
                    </TableCell>
                    <TableCell className="max-w-[160px] truncate text-xs text-muted-foreground">
                      {displayNote(m.note)}
                    </TableCell>
                    {isAdminUser && (
                      <TableCell className="text-right">
                        {!isReversal && !alreadyReversed ? (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={revPending}
                            onClick={() =>
                              startRev(async () => {
                                const res = await runMutation(
                                  "reverseStockMovement",
                                  { id: m.id },
                                );
                                if (res.error) {
                                  window.alert(res.error);
                                  return;
                                }
                                window.location.reload();
                              })
                            }
                          >
                            Ters kayıt
                          </Button>
                        ) : alreadyReversed ? (
                          <span className="text-xs text-muted-foreground">
                            Terslendi
                          </span>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
