"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { StockTrackingItem } from "@/types/database";
import { qualityLabel } from "@/lib/stock-tracking-utils";
import { runMutation } from "@/lib/client-mutation";
import { matchesFlexibleSearch, rankFlexibleMatches } from "@/lib/search";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

const SETUP_SQL = `create table if not exists public.stock_tracking (
  id uuid primary key default gen_random_uuid(),
  product_name text not null,
  size_label text not null,
  quantity integer not null default 0 check (quantity >= 0),
  supplier_name text,
  quality_name text,
  note text,
  sort_order integer not null default 0,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_name, size_label)
);
alter table public.stock_tracking add column if not exists quality_name text;
alter table public.stock_tracking enable row level security;
create policy "stock_tracking_all_approved" on public.stock_tracking
  for all using (public.is_approved_user())
  with check (public.is_approved_user());`;

type Props = {
  rows: StockTrackingItem[];
  suppliers: string[];
  isAdminUser?: boolean;
  tableMissing?: boolean;
  loadError?: string;
};

type Draft = {
  product_name: string;
  size_label: string;
  quantity: string;
  supplier_name: string;
  quality_name: string;
};

const emptyDraft = (): Draft => ({
  product_name: "",
  size_label: "",
  quantity: "1",
  supplier_name: "",
  quality_name: "",
});

export function StockTrackingView({
  rows: serverRows,
  suppliers: initialSuppliers,
  isAdminUser,
  tableMissing,
  loadError,
}: Props) {
  const [pending, startTransition] = useTransition();
  const [rows, setRows] = useState(serverRows);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [filter, setFilter] = useState("");
  const [quality, setQuality] = useState("");
  const [supplier, setSupplier] = useState("");
  const [extraQualities, setExtraQualities] = useState<string[]>([]);
  const [extraSuppliers, setExtraSuppliers] = useState<string[]>([]);
  const [newSupplierName, setNewSupplierName] = useState("");
  const [newQualityName, setNewQualityName] = useState("");
  const [showAddForms, setShowAddForms] = useState(false);

  useEffect(() => {
    setRows(serverRows);
  }, [serverRows]);

  const supplierOptions = useMemo(() => {
    const set = new Set<string>([
      ...initialSuppliers,
      ...extraSuppliers,
      ...(rows.map((r) => r.supplier_name).filter(Boolean) as string[]),
    ]);
    return [...set].sort((a, b) => a.localeCompare(b, "tr"));
  }, [initialSuppliers, extraSuppliers, rows]);

  const qualityOptions = useMemo(() => {
    const set = new Set<string>(extraQualities);
    for (const r of rows) {
      set.add(qualityLabel(r.product_name, r.quality_name));
    }
    return [...set]
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, "tr"));
  }, [rows, extraQualities]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (supplier && (r.supplier_name ?? "") !== supplier) return false;
      const q = qualityLabel(r.product_name, r.quality_name);
      if (quality && q.toLocaleLowerCase("tr-TR") !== quality.toLocaleLowerCase("tr-TR")) {
        return false;
      }
      return matchesFlexibleSearch(
        filter,
        r.product_name,
        r.size_label,
        r.supplier_name,
        r.quality_name,
      );
    });
  }, [rows, filter, quality, supplier]);

  const suggestions = useMemo(() => {
    if (filter.trim().length < 2) return [];
    return rankFlexibleMatches(
      filter,
      rows,
      (r) => [r.product_name, r.size_label, r.supplier_name, r.quality_name],
      10,
    );
  }, [filter, rows]);

  const totalQty = useMemo(
    () => filtered.reduce((s, r) => s + (Number(r.quantity) || 0), 0),
    [filtered],
  );

  function addRow() {
    const qty = Math.floor(Number(draft.quantity));
    if (!draft.product_name.trim()) {
      toast.error("Ürün adı gerekli");
      return;
    }
    if (!draft.size_label.trim()) {
      toast.error("Ebat gerekli");
      return;
    }
    if (!Number.isFinite(qty) || qty < 0) {
      toast.error("Adet geçersiz");
      return;
    }
    startTransition(async () => {
      const res = await runMutation("saveStockTracking", {
        product_name: draft.product_name,
        size_label: draft.size_label,
        quantity: qty,
        supplier_name: draft.supplier_name || null,
        quality_name: draft.quality_name || null,
      });
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success(res.success ?? "Eklendi");
      setDraft((d) => ({
        ...emptyDraft(),
        supplier_name: d.supplier_name,
        quality_name: d.quality_name,
      }));
      // Listeye yerel ekle (sayfa yenileme yok)
      setRows((list) => [
        {
          id: `tmp-${Date.now()}`,
          product_name: draft.product_name.trim(),
          size_label: draft.size_label.trim(),
          quantity: qty,
          supplier_name: draft.supplier_name || null,
          quality_name: draft.quality_name || null,
          note: null,
          sort_order: 0,
          created_by: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        ...list,
      ]);
    });
  }

  function setQty(id: string, quantity: number) {
    const prev = rows.find((r) => r.id === id)?.quantity;
    setRows((list) =>
      list.map((r) => (r.id === id ? { ...r, quantity } : r)),
    );
    startTransition(async () => {
      const data = await runMutation("setStockQty", { id, quantity });
      if (data.error) {
        toast.error(data.error);
        if (prev != null) {
          setRows((list) =>
            list.map((r) => (r.id === id ? { ...r, quantity: prev } : r)),
          );
        }
      }
    });
  }

  function remove(id: string) {
    if (!window.confirm("Bu stok kalemi silinsin mi?")) return;
    const snapshot = rows;
    setRows((list) => list.filter((r) => r.id !== id));
    startTransition(async () => {
      const res = await runMutation("deleteStockTracking", { id });
      if (res.error) {
        toast.error(res.error);
        setRows(snapshot);
        return;
      }
      toast.success("Silindi");
    });
  }

  function addQualityLocal() {
    const name = newQualityName.trim();
    if (!name) {
      toast.error("Kalite adı gerekli");
      return;
    }
    setExtraQualities((prev) =>
      prev.some((q) => q.toLocaleLowerCase("tr-TR") === name.toLocaleLowerCase("tr-TR"))
        ? prev
        : [...prev, name],
    );
    setDraft((d) => ({ ...d, quality_name: name }));
    setQuality(name);
    setNewQualityName("");
    toast.success(`Kalite eklendi: ${name}`);
  }

  function addSupplier() {
    const name = newSupplierName.trim();
    if (!name) {
      toast.error("Tedarikçi adı gerekli");
      return;
    }
    if (!isAdminUser) {
      setExtraSuppliers((prev) => (prev.includes(name) ? prev : [...prev, name]));
      setDraft((d) => ({ ...d, supplier_name: name }));
      setSupplier(name);
      setNewSupplierName("");
      toast.success(`Firma listesine eklendi: ${name}`);
      return;
    }
    // Yerel listeye ekle (DB tedarikçisi Ürün Kataloğu’ndan yönetilir)
    setExtraSuppliers((prev) => (prev.includes(name) ? prev : [...prev, name]));
    setDraft((d) => ({ ...d, supplier_name: name }));
    setSupplier(name);
    setNewSupplierName("");
    toast.success(`Firma listesine eklendi: ${name}`);
  }

  if (tableMissing) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Stok takip tablosu henüz kurulmadı</AlertTitle>
        <AlertDescription className="space-y-3">
          <p>
            Supabase SQL Editor’da aşağıdaki komutu bir kez çalıştırın, sonra
            sayfayı yenileyin.
          </p>
          <pre className="max-h-48 overflow-auto rounded-lg bg-black/80 p-3 text-[11px] text-white whitespace-pre-wrap">
            {SETUP_SQL}
          </pre>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              void navigator.clipboard.writeText(SETUP_SQL);
              toast.success("SQL kopyalandı");
            }}
          >
            SQL’i kopyala
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (loadError) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Kayıtlar yüklenemedi</AlertTitle>
        <AlertDescription>{loadError}</AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setShowAddForms((v) => !v)}
        >
          {showAddForms ? "Formu gizle" : "Tedarikçi / kalite / kalem ekle"}
        </Button>
        <p className="text-xs text-muted-foreground">
          {filtered.length} kalem · {totalQty} adet
          {rows.length !== filtered.length ? ` · toplam ${rows.length}` : ""}
        </p>
      </div>

      {showAddForms && (
        <div className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-border/70 p-3">
              <h3 className="mb-2 text-sm font-semibold">Yeni tedarikçi</h3>
              <div className="flex gap-2">
                <Input
                  placeholder="Örn. Caretta"
                  value={newSupplierName}
                  onChange={(e) => setNewSupplierName(e.target.value)}
                />
                <Button type="button" onClick={addSupplier} disabled={pending}>
                  Ekle
                </Button>
              </div>
              {!isAdminUser && (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Yönetici değilseniz firma yalnız bu ekranın listesine eklenir.
                </p>
              )}
            </div>
            <div className="rounded-xl border border-border/70 p-3">
              <h3 className="mb-2 text-sm font-semibold">Yeni halı kalitesi</h3>
              <div className="flex gap-2">
                <Input
                  placeholder="Örn. Sunset"
                  value={newQualityName}
                  onChange={(e) => setNewQualityName(e.target.value)}
                />
                <Button type="button" onClick={addQualityLocal}>
                  Ekle
                </Button>
              </div>
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold">Yeni stok kalemi</h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="space-y-1.5 lg:col-span-2">
                <Label htmlFor="st-name">Ürün adı</Label>
                <Input
                  id="st-name"
                  placeholder="Örn. Sunset 910 Krem"
                  value={draft.product_name}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, product_name: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-size">Ebat</Label>
                <Input
                  id="st-size"
                  placeholder="160x230"
                  value={draft.size_label}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, size_label: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-qty">Adet</Label>
                <Input
                  id="st-qty"
                  type="number"
                  min="0"
                  step="1"
                  value={draft.quantity}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, quantity: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-quality">Kalite</Label>
                <Input
                  id="st-quality"
                  list="st-quality-list"
                  placeholder="Sunset"
                  value={draft.quality_name}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, quality_name: e.target.value }))
                  }
                />
                <datalist id="st-quality-list">
                  {qualityOptions.map((q) => (
                    <option key={q} value={q} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-1.5 sm:col-span-2 lg:col-span-2">
                <Label htmlFor="st-firm">Tedarikçi</Label>
                <select
                  id="st-firm"
                  className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
                  value={draft.supplier_name}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, supplier_name: e.target.value }))
                  }
                >
                  <option value="">—</option>
                  {supplierOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mt-3 flex justify-end">
              <Button type="button" onClick={addRow} disabled={pending}>
                <Plus className="size-4" />
                {pending ? "Kaydediliyor…" : "Kalem ekle"}
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <div className="relative max-w-lg">
          <Input
            placeholder="Ürün, kalite, ebat veya firma ara… (esnek)"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          {suggestions.length > 0 && (
            <div className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-border bg-card shadow-lg">
              {suggestions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className="flex w-full flex-col items-start gap-0.5 border-b border-border/50 px-3 py-2 text-left text-sm last:border-0 hover:bg-muted/50"
                  onClick={() => {
                    setFilter(s.product_name);
                    setQuality(qualityLabel(s.product_name, s.quality_name));
                    if (s.supplier_name) setSupplier(s.supplier_name);
                  }}
                >
                  <span className="font-medium">{s.product_name}</span>
                  <span className="text-xs text-muted-foreground">
                    {qualityLabel(s.product_name, s.quality_name)} ·{" "}
                    {s.size_label}
                    {s.supplier_name ? ` · ${s.supplier_name}` : ""}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          <span className="self-center text-[11px] font-medium text-muted-foreground">
            Tedarikçi:
          </span>
          <Button
            type="button"
            size="sm"
            variant={supplier === "" ? "default" : "outline"}
            onClick={() => setSupplier("")}
          >
            Tümü
          </Button>
          {supplierOptions.map((s) => (
            <Button
              key={s}
              type="button"
              size="sm"
              variant={supplier === s ? "default" : "outline"}
              onClick={() => setSupplier(s === supplier ? "" : s)}
            >
              {s}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5">
          <span className="self-center text-[11px] font-medium text-muted-foreground">
            Kalite:
          </span>
          <Button
            type="button"
            size="sm"
            variant={quality === "" ? "default" : "outline"}
            onClick={() => setQuality("")}
          >
            Tümü
          </Button>
          {qualityOptions.map((q) => (
            <Button
              key={q}
              type="button"
              size="sm"
              variant={
                quality.toLocaleLowerCase("tr-TR") ===
                q.toLocaleLowerCase("tr-TR")
                  ? "default"
                  : "outline"
              }
              onClick={() =>
                setQuality(
                  quality.toLocaleLowerCase("tr-TR") ===
                    q.toLocaleLowerCase("tr-TR")
                    ? ""
                    : q,
                )
              }
            >
              {q}
            </Button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground shadow-sm">
          Eşleşen stok kalemi yok. Filtreyi temizleyin veya kalem ekleyin.
        </div>
      ) : (
        <div className="columns-1 gap-4 md:columns-2 xl:columns-3 2xl:columns-4">
          {groupByQuality(filtered).map((block) => (
            <div
              key={block.quality}
              className="mb-4 break-inside-avoid overflow-hidden rounded-xl border border-border bg-card shadow-sm"
            >
              <div className="bg-cyan-500 px-3 py-1.5 text-xs font-bold tracking-wide text-white">
                {block.quality}
                <span className="ml-2 font-normal opacity-90">
                  {block.items.length} kalem
                </span>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-cyan-500/15 text-left text-[11px] font-semibold uppercase tracking-wide text-foreground">
                    <th className="px-2 py-1.5">Ürün adı</th>
                    <th className="px-2 py-1.5">Ebat</th>
                    <th className="px-2 py-1.5 text-right">Adet</th>
                    <th className="w-8 px-1 py-1.5" />
                  </tr>
                </thead>
                <tbody>
                  {block.items.map((row) => (
                    <tr
                      key={row.id}
                      className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                    >
                      <td
                        className="max-w-[9rem] truncate px-2 py-1 font-medium"
                        title={row.product_name}
                      >
                        {row.product_name}
                        {row.supplier_name && (
                          <span className="mt-0.5 block truncate text-[10px] font-normal text-muted-foreground">
                            {row.supplier_name}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1 tabular-nums">
                        {row.size_label}
                      </td>
                      <td className="px-1 py-1">
                        <div className="flex items-center justify-end gap-0.5">
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            disabled={row.quantity <= 0}
                            onClick={() =>
                              setQty(row.id, Math.max(0, row.quantity - 1))
                            }
                            aria-label="Azalt"
                          >
                            <Minus className="size-3" />
                          </Button>
                          <Input
                            type="number"
                            min="0"
                            step="1"
                            className={cn(
                              "h-7 w-12 px-1 text-center text-sm tabular-nums",
                              row.quantity <= 1 && "font-bold text-red-600",
                            )}
                            defaultValue={row.quantity}
                            key={`${row.id}-${row.quantity}`}
                            onBlur={(e) => {
                              const n = Math.floor(Number(e.target.value));
                              if (
                                Number.isFinite(n) &&
                                n >= 0 &&
                                n !== row.quantity
                              ) {
                                setQty(row.id, n);
                              }
                            }}
                          />
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            onClick={() => setQty(row.id, row.quantity + 1)}
                            aria-label="Artır"
                          >
                            <Plus className="size-3" />
                          </Button>
                        </div>
                      </td>
                      <td className="px-1 py-1">
                        <Button
                          type="button"
                          size="icon-xs"
                          variant="ghost"
                          disabled={pending}
                          onClick={() => remove(row.id)}
                          aria-label="Sil"
                        >
                          <Trash2 className="size-3 text-destructive" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function groupByQuality(items: StockTrackingItem[]) {
  const map = new Map<string, StockTrackingItem[]>();
  for (const item of items) {
    const key = qualityLabel(item.product_name, item.quality_name);
    const list = map.get(key) ?? [];
    list.push(item);
    map.set(key, list);
  }
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], "tr"))
    .map(([quality, list]) => ({
      quality,
      items: list.sort((a, b) => {
        const n = a.product_name.localeCompare(b.product_name, "tr");
        if (n !== 0) return n;
        return a.size_label.localeCompare(b.size_label, "tr");
      }),
    }));
}
