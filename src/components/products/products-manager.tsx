"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { Supplier } from "@/types/database";
import type { ProductWithSupplier } from "@/lib/products";
import { toast } from "sonner";
import { runMutation } from "@/lib/client-mutation";
import { matchesFlexibleSearch } from "@/lib/search";
import { formatMoneyTRY, formatNumberTR } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function entries(fd: FormData) {
  const o: Record<string, string> = {};
  fd.forEach((v, k) => {
    o[k] = String(v);
  });
  return o;
}

export function ProductsManager({
  products,
  suppliers,
  isAdminUser,
  initialQuery,
  initialSupplierId,
  lockSupplier = false,
  manageTitle,
}: {
  products: ProductWithSupplier[];
  suppliers: Supplier[];
  isAdminUser: boolean;
  initialQuery: string;
  initialSupplierId: string;
  /** Tedarikçi sabit (katalog/[id] sayfası) */
  lockSupplier?: boolean;
  manageTitle?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [editing, setEditing] = useState<ProductWithSupplier | null>(null);
  const [pending, startTransition] = useTransition();
  const [localQ, setLocalQ] = useState(initialQuery);

  function runForm(name: string, fd: FormData, reload = true) {
    setFormError(null);
    setFormSuccess(null);
    startTransition(async () => {
      const res = await runMutation(name, entries(fd));
      if (res.error) {
        setFormError(res.error);
        toast.error(res.error);
        return;
      }
      setFormSuccess(res.success ?? "Tamam");
      toast.success(res.success ?? "Tamam");
      if (reload) window.location.reload();
    });
  }

  const qualityCounts = (() => {
    const map = new Map<string, { count: number; unit: number | null }>();
    for (const p of products) {
      const q = (p.quality_name ?? "").trim();
      if (!q) continue;
      const cur = map.get(q) ?? { count: 0, unit: null };
      cur.count += 1;
      if (cur.unit == null && p.unit_price_per_m2 != null) {
        cur.unit = Number(p.unit_price_per_m2);
      }
      map.set(q, cur);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], "tr"));
  })();

  const visible = useMemo(
    () =>
      products.filter((p) =>
        matchesFlexibleSearch(localQ, p.name, p.quality_name, p.size_label),
      ),
    [products, localQ],
  );

  function applyFilters(formData: FormData) {
    const q = String(formData.get("q") || "").trim();
    setLocalQ(q);
    if (lockSupplier && initialSupplierId) {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      const qs = params.toString();
      router.push(`/katalog/${initialSupplierId}${qs ? `?${qs}` : ""}`);
      return;
    }
    const params = new URLSearchParams(searchParams.toString());
    const supplierId = String(formData.get("supplier_id") || "");
    if (q) params.set("q", q);
    else params.delete("q");
    if (supplierId) params.set("supplier", supplierId);
    else params.delete("supplier");
    router.push(`/urunler?${params.toString()}`);
  }

  return (
    <div className="space-y-6">
      {manageTitle && (
        <p className="text-sm font-medium text-muted-foreground">{manageTitle}</p>
      )}

      {isAdminUser && qualityCounts.length > 0 && (
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <h2 className="text-sm font-semibold">Kalite bazlı fiyat güncelle</h2>
          <p className="mb-3 text-xs text-muted-foreground">
            Seçilen kalitedeki tüm ürünlerin m² birim fiyatını tek seferde
            değiştirir; Total = m² × birim.
          </p>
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
            className="grid gap-3 md:grid-cols-[1fr_160px_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              runForm("updateQualityPrice", new FormData(e.currentTarget));
            }}
          >
            <input type="hidden" name="supplier_id" value={initialSupplierId} />
            <div className="space-y-1.5">
              <Label htmlFor="quality_name">Kalite</Label>
              <select
                id="quality_name"
                name="quality_name"
                required
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
                defaultValue={qualityCounts[0]?.[0]}
              >
                {qualityCounts.map(([name, meta]) => (
                  <option key={name} value={name}>
                    {name} ({meta.count} ürün)
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="unit_price_per_m2_bulk">Yeni birim fiyat (m²)</Label>
              <Input
                id="unit_price_per_m2_bulk"
                name="unit_price_per_m2"
                type="number"
                min={0}
                step="0.01"
                required
                defaultValue={qualityCounts[0]?.[1].unit ?? ""}
              />
            </div>
            <div className="flex items-end">
              <Button type="submit" disabled={pending}>
                {pending ? "Güncelleniyor…" : "Kaliteyi Güncelle"}
              </Button>
            </div>
          </form>
        </div>
      )}

      <form
        className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-end"
        action={applyFilters}
      >
        <div className="flex-1 space-y-1.5">
          <Label htmlFor="q">Ara (stok kodu / kalite / ölçü)</Label>
          <Input
            id="q"
            name="q"
            defaultValue={initialQuery}
            placeholder="Örn. mutfak antrasit 100x"
          />
        </div>
        {!lockSupplier && (
          <div className="space-y-1.5 sm:w-56">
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
        )}
        <Button type="submit" variant="outline">
          Filtrele
        </Button>
      </form>

      {isAdminUser && (
        <div className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-medium">Yeni ürün ekle</h2>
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
              runForm("createProduct", new FormData(e.currentTarget));
            }}
          >
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="name">Stok kodu / ürün adı</Label>
              <Input id="name" name="name" required placeholder="E104_bej_80X300" />
            </div>
            {lockSupplier ? (
              <input type="hidden" name="supplier_id" value={initialSupplierId} />
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="supplier_id_new">Tedarikçi</Label>
                <select
                  id="supplier_id_new"
                  name="supplier_id"
                  required
                  className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
                  defaultValue=""
                >
                  <option value="" disabled>
                    Seçin
                  </option>
                  {suppliers
                    .filter((s) => s.is_active)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </select>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="purchase_price">Alış (Total Fiyat ₺)</Label>
              <Input
                id="purchase_price"
                name="purchase_price"
                type="number"
                step="0.01"
                min="0"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="unit_price_per_m2">Birim ₺/m²</Label>
              <Input
                id="unit_price_per_m2"
                name="unit_price_per_m2"
                type="number"
                step="0.01"
                min="0"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="area_m2">m²</Label>
              <Input id="area_m2" name="area_m2" type="number" step="0.01" min="0" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="quality_name">Kalite</Label>
              <Input id="quality_name" name="quality_name" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="size_label">Boyut (bilgi)</Label>
              <Input id="size_label" name="size_label" placeholder="80 x 300" />
            </div>
            <div className="md:col-span-3">
              <Button type="submit" disabled={pending}>
                {pending ? "Kaydediliyor…" : "Ürün ekle"}
              </Button>
            </div>
          </form>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Stok kodu</TableHead>
              {!lockSupplier && <TableHead>Tedarikçi</TableHead>}
              <TableHead>Kalite</TableHead>
              <TableHead className="text-right">Alış ₺</TableHead>
              <TableHead className="text-right">Stok</TableHead>
              <TableHead>Durum</TableHead>
              {isAdminUser && <TableHead className="text-right">İşlem</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-muted-foreground">
                  Ürün bulunamadı.
                </TableCell>
              </TableRow>
            ) : (
              visible.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="max-w-[240px] font-medium">
                    <div className="truncate" title={p.name}>
                      {p.name}
                    </div>
                    {p.size_label && (
                      <div className="text-xs text-muted-foreground">
                        {p.size_label}
                        {p.area_m2 != null
                          ? ` · ${formatNumberTR(Number(p.area_m2))} m²`
                          : ""}
                      </div>
                    )}
                  </TableCell>
                  {!lockSupplier && (
                    <TableCell>{p.suppliers?.name ?? "—"}</TableCell>
                  )}
                  <TableCell>{p.quality_name ?? "—"}</TableCell>
                  <TableCell className="text-right">
                    <div className="tabular-nums">
                      {formatMoneyTRY(Number(p.purchase_price))}
                    </div>
                    {p.unit_price_per_m2 != null && (
                      <div className="text-xs text-muted-foreground">
                        {formatMoneyTRY(Number(p.unit_price_per_m2))}/m²
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatNumberTR(Number(p.stock_qty), 3)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={p.is_active ? "default" : "secondary"}>
                      {p.is_active ? "Aktif" : "Pasif"}
                    </Badge>
                  </TableCell>
                  {isAdminUser && (
                    <TableCell className="space-x-2 text-right">
                      <Dialog
                        open={editing?.id === p.id}
                        onOpenChange={(open) => setEditing(open ? p : null)}
                      >
                        <DialogTrigger
                          render={<Button variant="outline" size="sm" />}
                        >
                          Fiyat / Düzenle
                        </DialogTrigger>
                        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
                          <DialogHeader>
                            <DialogTitle>Ürün düzenle</DialogTitle>
                          </DialogHeader>
                          {formError && (
                            <Alert variant="destructive">
                              <AlertDescription>{formError}</AlertDescription>
                            </Alert>
                          )}
                          <form
                            className="grid gap-3"
                            onSubmit={(e) => {
                              e.preventDefault();
                              runForm(
                                "updateProduct",
                                new FormData(e.currentTarget),
                              );
                            }}
                          >
                            <input type="hidden" name="id" value={p.id} />
                            <div className="space-y-1.5">
                              <Label>Stok kodu</Label>
                              <Input name="name" defaultValue={p.name} required />
                            </div>
                            <div className="space-y-1.5">
                              <Label>Tedarikçi</Label>
                              <select
                                name="supplier_id"
                                defaultValue={p.supplier_id}
                                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
                              >
                                {suppliers.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                              <div className="space-y-1.5">
                                <Label>Alış (Total)</Label>
                                <Input
                                  name="purchase_price"
                                  type="number"
                                  step="0.01"
                                  defaultValue={p.purchase_price}
                                  required
                                />
                              </div>
                              <div className="space-y-1.5">
                                <Label>Birim ₺/m²</Label>
                                <Input
                                  name="unit_price_per_m2"
                                  type="number"
                                  step="0.01"
                                  defaultValue={p.unit_price_per_m2 ?? ""}
                                />
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                              <div className="space-y-1.5">
                                <Label>m²</Label>
                                <Input
                                  name="area_m2"
                                  type="number"
                                  step="0.01"
                                  defaultValue={p.area_m2 ?? ""}
                                />
                              </div>
                              <div className="space-y-1.5">
                                <Label>Kalite</Label>
                                <Input
                                  name="quality_name"
                                  defaultValue={p.quality_name ?? ""}
                                />
                              </div>
                            </div>
                            <div className="space-y-1.5">
                              <Label>Boyut (bilgi)</Label>
                              <Input
                                name="size_label"
                                defaultValue={p.size_label ?? ""}
                              />
                            </div>
                            <Button type="submit" disabled={pending}>
                              {pending ? "Kaydediliyor…" : "Kaydet"}
                            </Button>
                          </form>
                        </DialogContent>
                      </Dialog>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () => {
                            const res = await runMutation("setProductActive", {
                              id: p.id,
                              active: !p.is_active,
                            });
                            if (res.error) {
                              toast.error(res.error);
                              return;
                            }
                            toast.success(res.success ?? "Güncellendi");
                            window.location.reload();
                          })
                        }
                      >
                        {p.is_active ? "Pasife al" : "Aktifleştir"}
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () => {
                            if (
                              !confirm(
                                `"${p.name}" kalıcı silinsin mi? Stok hareketleri de silinir. Bu işlem geri alınamaz.`,
                              )
                            ) {
                              return;
                            }
                            const res = await runMutation("deleteProduct", {
                              id: p.id,
                            });
                            if (res.error) {
                              toast.error(res.error);
                              return;
                            }
                            toast.success(res.success ?? "Silindi");
                            window.location.reload();
                          })
                        }
                      >
                        Sil
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
