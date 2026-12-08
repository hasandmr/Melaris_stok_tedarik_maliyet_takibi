"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatInTimeZone } from "date-fns-tz";
import { tr } from "date-fns/locale";
import { CalendarClock, ChevronDown, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { StockMovementRow } from "@/lib/stock-queries";
import type { ProductWithSupplier } from "@/lib/products";
import { resolveCustomerName } from "@/lib/customer-name";
import { matchesFlexibleSearch } from "@/lib/search";
import { remapMovedAtToIstanbulDay } from "@/lib/reports";
import { runMutation } from "@/lib/client-mutation";
import {
  formatDateTimeTR,
  formatMoneyTRY,
  formatNumberTR,
} from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LinkButton } from "@/components/ui/link-button";

const TZ = "Europe/Istanbul";

type EditLine = {
  key: string;
  id: string | null;
  productId: string;
  productName: string;
  supplierName: string;
  quantity: number;
  unitPrice: number;
  note: string;
  customerName: string;
  movedAt: string;
  deleted: boolean;
};

type Props = {
  movements: StockMovementRow[];
  products: ProductWithSupplier[];
};

function dayKeyOf(iso: string): string {
  return formatInTimeZone(new Date(iso), TZ, "yyyy-MM-dd");
}

function dayHeading(dayKey: string): string {
  return formatInTimeZone(
    new Date(`${dayKey}T12:00:00+03:00`),
    TZ,
    "dd.MM.yyyy EEEE",
    { locale: tr },
  );
}

function toLocalInputValue(iso: string): string {
  return formatInTimeZone(new Date(iso), TZ, "yyyy-MM-dd'T'HH:mm");
}

/** datetime-local değeri İstanbul duvar saati olarak okunur. */
function fromLocalInputValue(local: string): string {
  const withSeconds = local.length === 16 ? `${local}:00` : local;
  return new Date(`${withSeconds}+03:00`).toISOString();
}

function movementToLine(m: StockMovementRow): EditLine {
  return {
    key: m.id,
    id: m.id,
    productId: m.product_id,
    productName: m.product_name_snapshot,
    supplierName: m.suppliers?.name ?? "—",
    quantity: Number(m.quantity) || 0,
    unitPrice: Number(m.unit_price) || 0,
    note: m.note ?? "",
    customerName: resolveCustomerName(m),
    movedAt: m.moved_at,
    deleted: false,
  };
}

export function OrdersEditView({ movements, products }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [lines, setLines] = useState<EditLine[]>(() =>
    movements.map(movementToLine),
  );
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(
    () => new Set(),
  );
  const [dayTargets, setDayTargets] = useState<Record<string, string>>({});
  const [productQuery, setProductQuery] = useState("");
  const [addProductId, setAddProductId] = useState("");
  const [addQty, setAddQty] = useState("1");
  const [addCustomerName, setAddCustomerName] = useState("");
  const [addDay, setAddDay] = useState(
    formatInTimeZone(new Date(), TZ, "yyyy-MM-dd"),
  );

  const originals = useMemo(() => {
    const map = new Map<string, EditLine>();
    for (const m of movements) map.set(m.id, movementToLine(m));
    return map;
  }, [movements]);

  const filteredProducts = useMemo(() => {
    return products
      .filter((p) =>
        matchesFlexibleSearch(productQuery, p.name, p.suppliers?.name),
      )
      .slice(0, 80);
  }, [products, productQuery]);

  const groups = useMemo(() => {
    const map = new Map<string, EditLine[]>();
    for (const line of lines) {
      if (line.deleted) continue;
      const key = dayKeyOf(line.movedAt);
      const list = map.get(key) ?? [];
      list.push(line);
      map.set(key, list);
    }
    return [...map.keys()]
      .sort((a, b) => b.localeCompare(a))
      .map((dayKey) => {
        const dayLines = map.get(dayKey)!;
        const totalQty = dayLines.reduce((s, l) => s + l.quantity, 0);
        const totalAmount = dayLines.reduce(
          (s, l) => s + l.quantity * l.unitPrice,
          0,
        );
        return { dayKey, lines: dayLines, totalQty, totalAmount };
      });
  }, [lines]);

  function patchLine(key: string, patch: Partial<EditLine>) {
    setLines((prev) =>
      prev.map((l) => (l.key === key ? { ...l, ...patch } : l)),
    );
  }

  function markDeleted(key: string) {
    setLines((prev) =>
      prev.map((l) => {
        if (l.key !== key) return l;
        if (!l.id) return { ...l, deleted: true };
        return { ...l, deleted: true };
      }),
    );
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
  }

  function toggleLineSelected(key: string, checked: boolean) {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (checked) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  function toggleDaySelected(dayLines: EditLine[], checked: boolean) {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      for (const line of dayLines) {
        if (checked) next.add(line.key);
        else next.delete(line.key);
      }
      return next;
    });
  }

  function applyDayDate(dayKey: string, keys: string[], targetDay: string) {
    if (!targetDay) {
      toast.error("Hedef gün seçin");
      return;
    }
    if (keys.length === 0) {
      toast.error("Güncellenecek kalem seçin");
      return;
    }
    setLines((prev) =>
      prev.map((l) => {
        if (!keys.includes(l.key) || l.deleted) return l;
        return {
          ...l,
          movedAt: remapMovedAtToIstanbulDay(l.movedAt, targetDay),
        };
      }),
    );
    toast.success(
      `${keys.length} kalem ${dayHeading(dayKey)} → ${dayHeading(targetDay)} (kaydetmeyi unutmayın)`,
    );
  }

  function addLine() {
    const product = products.find((p) => p.id === addProductId);
    if (!product) {
      toast.error("Ürün seçin");
      return;
    }
    const qty = Number(addQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error("Adet 0’dan büyük olmalı");
      return;
    }
    const movedAt = new Date(`${addDay}T12:00:00+03:00`).toISOString();
    const key = `new-${crypto.randomUUID()}`;
    setLines((prev) => [
      {
        key,
        id: null,
        productId: product.id,
        productName: product.name,
        supplierName: product.suppliers?.name ?? "—",
        quantity: qty,
        unitPrice: Number(product.purchase_price) || 0,
        note: "",
        customerName: addCustomerName.trim(),
        movedAt,
        deleted: false,
      },
      ...prev,
    ]);
    setAddProductId("");
    setProductQuery("");
    setAddQty("1");
    setAddCustomerName("");
    toast.success("Kalem eklendi — kaydetmeyi unutmayın");
  }

  function save() {
    const deletes: string[] = [];
    const updates: Array<{
      id: string;
      quantity: number;
      unitPrice: number;
      note: string | null;
      customerName: string | null;
      movedAt: string;
    }> = [];
    const adds: Array<{
      productId: string;
      quantity: number;
      unitPrice: number;
      note: string | null;
      customerName: string | null;
      movedAt: string;
    }> = [];

    for (const line of lines) {
      if (line.id && line.deleted) {
        deletes.push(line.id);
        continue;
      }
      if (!line.id && !line.deleted) {
        adds.push({
          productId: line.productId,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          note: line.note.trim() || null,
          customerName: line.customerName.trim() || null,
          movedAt: line.movedAt,
        });
        continue;
      }
      if (!line.id || line.deleted) continue;
      const orig = originals.get(line.id);
      if (!orig) continue;
      const note = line.note.trim() || null;
      const origNote = orig.note.trim() || null;
      const customerName = line.customerName.trim() || null;
      const origCustomer = orig.customerName.trim() || null;
      if (
        line.quantity !== orig.quantity ||
        line.unitPrice !== orig.unitPrice ||
        note !== origNote ||
        customerName !== origCustomer ||
        line.movedAt !== orig.movedAt
      ) {
        updates.push({
          id: line.id,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          note,
          customerName,
          movedAt: line.movedAt,
        });
      }
    }

    if (deletes.length + updates.length + adds.length === 0) {
      router.push("/siparislerim");
      return;
    }

    startTransition(async () => {
      // Büyük silme setlerini parçala — proxy zaman aşımı / bağlantı hatası azaltır
      const DELETE_CHUNK = 25;
      if (deletes.length > DELETE_CHUNK && updates.length === 0 && adds.length === 0) {
        let total = 0;
        for (let i = 0; i < deletes.length; i += DELETE_CHUNK) {
          const chunk = deletes.slice(i, i + DELETE_CHUNK);
          const res = await runMutation(
            "saveOrderCorrections",
            { deletes: chunk, updates: [], adds: [] },
            { timeoutMs: 180_000 },
          );
          if (res.error) {
            toast.error(
              `${total} silindi; devamı hata: ${res.error}. Sayfayı yenileyip kalanları tekrar deneyin.`,
            );
            window.location.assign("/siparislerim/duzenle");
            return;
          }
          total += chunk.length;
        }
        toast.success(`${total} kalem silindi`);
        window.location.assign("/siparislerim");
        return;
      }

      const res = await runMutation(
        "saveOrderCorrections",
        { deletes, updates, adds },
        { timeoutMs: 180_000 },
      );
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success(res.success ?? "Kaydedildi");
      window.location.assign("/siparislerim");
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Kayıt Düzelt
          </h1>
          <p className="text-sm text-muted-foreground">
            Geçmiş alış kalemlerini düzenleyin, silin veya ekleyin · kaydedince
            Siparişlerim’e dönülür
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <LinkButton href="/siparislerim" variant="outline">
            İptal
          </LinkButton>
          <Button type="button" onClick={save} disabled={pending}>
            {pending ? "Kaydediliyor…" : "Kaydet"}
          </Button>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
        <h2 className="mb-3 text-sm font-medium">Kalem ekle</h2>
        <div className="grid gap-3 md:grid-cols-[1fr_10rem_8rem_9rem_auto]">
          <div className="space-y-1.5">
            <Label htmlFor="add-product-q">Ürün</Label>
            <Input
              id="add-product-q"
              placeholder="Stok kodu ara…"
              value={productQuery}
              onChange={(e) => setProductQuery(e.target.value)}
            />
            <select
              className="mt-1.5 h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
              value={addProductId}
              onChange={(e) => setAddProductId(e.target.value)}
            >
              <option value="">Ürün seçin</option>
              {filteredProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.suppliers?.name ?? ""} ·{" "}
                  {formatMoneyTRY(Number(p.purchase_price) || 0)}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="add-customer">Ad soyad</Label>
            <Input
              id="add-customer"
              placeholder="Kim adına"
              value={addCustomerName}
              onChange={(e) => setAddCustomerName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="add-qty">Adet</Label>
            <Input
              id="add-qty"
              type="number"
              min="0.001"
              step="any"
              value={addQty}
              onChange={(e) => setAddQty(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="add-day">Gün</Label>
            <Input
              id="add-day"
              type="date"
              value={addDay}
              onChange={(e) => setAddDay(e.target.value)}
            />
          </div>
          <div className="flex items-end">
            <Button type="button" variant="secondary" onClick={addLine}>
              <Plus className="size-4" />
              Ekle
            </Button>
          </div>
        </div>
      </div>

      {groups.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground shadow-sm">
          Düzenlenecek alış kaydı yok. Yukarıdan kalem ekleyebilirsiniz.
        </div>
      ) : (
        <div className="space-y-2">
          {groups.map((g, index) => (
            <details
              key={g.dayKey}
              className="group overflow-hidden rounded-2xl border border-border bg-card shadow-sm open:shadow-md"
              open={index === 0}
            >
              <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/40 [&::-webkit-details-marker]:hidden">
                <ChevronDown
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <p className="font-medium capitalize">
                    {dayHeading(g.dayKey)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {g.lines.length} kalem · {formatNumberTR(g.totalQty, 3)}{" "}
                    adet
                  </p>
                </div>
                <p className="shrink-0 text-sm font-semibold tabular-nums">
                  {formatMoneyTRY(g.totalAmount)}
                </p>
              </summary>

              <div className="border-t border-border">
                {(() => {
                  const dayKeys = g.lines.map((l) => l.key);
                  const selectedInDay = dayKeys.filter((k) =>
                    selectedKeys.has(k),
                  );
                  const allSelected =
                    dayKeys.length > 0 &&
                    selectedInDay.length === dayKeys.length;
                  const targetDay = dayTargets[g.dayKey] ?? g.dayKey;
                  return (
                    <div className="flex flex-wrap items-end gap-3 border-b border-border bg-muted/30 px-4 py-3">
                      <div className="space-y-1">
                        <Label
                          htmlFor={`edit-day-target-${g.dayKey}`}
                          className="text-xs"
                        >
                          Yeni sipariş günü
                        </Label>
                        <Input
                          id={`edit-day-target-${g.dayKey}`}
                          type="date"
                          className="h-8 w-[11rem]"
                          value={targetDay}
                          onChange={(e) =>
                            setDayTargets((prev) => ({
                              ...prev,
                              [g.dayKey]: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          applyDayDate(g.dayKey, dayKeys, targetDay)
                        }
                      >
                        <CalendarClock className="size-3.5" />
                        Günün tümünü taşı
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={selectedInDay.length === 0}
                        onClick={() =>
                          applyDayDate(g.dayKey, selectedInDay, targetDay)
                        }
                      >
                        Seçilenleri taşı ({selectedInDay.length})
                      </Button>
                      <label className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
                        <input
                          type="checkbox"
                          className="size-3.5 rounded border-input"
                          checked={allSelected}
                          onChange={(e) =>
                            toggleDaySelected(g.lines, e.target.checked)
                          }
                        />
                        Günün hepsini seç
                      </label>
                    </div>
                  );
                })()}
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="w-10 p-3 font-medium">
                          <span className="sr-only">Seç</span>
                        </th>
                        <th className="p-3 font-medium">Tarih</th>
                        <th className="p-3 font-medium">Ad soyad</th>
                        <th className="p-3 font-medium">Ürün</th>
                        <th className="p-3 font-medium">Tedarikçi</th>
                        <th className="p-3 font-medium">Not</th>
                        <th className="p-3 text-right font-medium">Adet</th>
                        <th className="p-3 text-right font-medium">Birim ₺</th>
                        <th className="p-3 text-right font-medium">Tutar</th>
                        <th className="p-3 font-medium">İşlem</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.lines.map((line) => (
                        <tr key={line.key} className="border-b last:border-0">
                          <td className="p-3 align-top">
                            <input
                              type="checkbox"
                              className="size-3.5 rounded border-input"
                              checked={selectedKeys.has(line.key)}
                              onChange={(e) =>
                                toggleLineSelected(line.key, e.target.checked)
                              }
                              aria-label={`${line.productName} seç`}
                            />
                          </td>
                          <td className="p-2 align-top">
                            <Input
                              type="datetime-local"
                              className="min-w-[11rem]"
                              value={toLocalInputValue(line.movedAt)}
                              onChange={(e) =>
                                patchLine(line.key, {
                                  movedAt: fromLocalInputValue(e.target.value),
                                })
                              }
                            />
                            <p className="mt-1 text-[10px] text-muted-foreground">
                              {formatDateTimeTR(line.movedAt)}
                            </p>
                          </td>
                          <td className="p-2 align-top">
                            <Input
                              value={line.customerName}
                              placeholder="Ad soyad"
                              onChange={(e) =>
                                patchLine(line.key, {
                                  customerName: e.target.value,
                                })
                              }
                            />
                          </td>
                          <td className="p-3 align-top font-medium">
                            {line.productName}
                            {!line.id && (
                              <span className="ml-1 text-xs font-normal text-primary">
                                (yeni)
                              </span>
                            )}
                          </td>
                          <td className="p-3 align-top">{line.supplierName}</td>
                          <td className="p-2 align-top">
                            <Input
                              value={line.note}
                              placeholder="Not"
                              onChange={(e) =>
                                patchLine(line.key, { note: e.target.value })
                              }
                            />
                          </td>
                          <td className="p-2 align-top">
                            <Input
                              type="number"
                              min="0.001"
                              step="any"
                              className="text-right tabular-nums"
                              value={line.quantity}
                              onChange={(e) =>
                                patchLine(line.key, {
                                  quantity: Number(e.target.value) || 0,
                                })
                              }
                            />
                          </td>
                          <td className="p-2 align-top">
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              className="text-right tabular-nums"
                              value={line.unitPrice}
                              onChange={(e) =>
                                patchLine(line.key, {
                                  unitPrice: Number(e.target.value) || 0,
                                })
                              }
                            />
                          </td>
                          <td className="p-3 align-top text-right font-medium tabular-nums">
                            {formatMoneyTRY(line.quantity * line.unitPrice)}
                          </td>
                          <td className="p-2 align-top">
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              onClick={() => markDeleted(line.key)}
                            >
                              <Trash2 className="size-3.5" />
                              Sil
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </details>
          ))}
        </div>
      )}

      <div className="sticky bottom-3 z-10 flex justify-end gap-2 rounded-xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur">
        <LinkButton href="/siparislerim" variant="outline">
          İptal
        </LinkButton>
        <Button type="button" onClick={save} disabled={pending}>
          {pending ? "Kaydediliyor…" : "Kaydet ve Siparişlerim’e dön"}
        </Button>
      </div>
    </div>
  );
}
