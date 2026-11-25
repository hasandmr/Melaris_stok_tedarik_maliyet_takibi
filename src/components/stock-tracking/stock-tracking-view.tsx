"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { StockTrackingItem } from "@/types/database";
import { seriesKey } from "@/lib/stock-tracking-utils";
import {
  deleteStockTrackingAction,
  saveStockTrackingAction,
  setStockTrackingQtyAction,
} from "@/app/actions/stock-tracking";
import { matchesFlexibleSearch } from "@/lib/search";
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
  note text,
  sort_order integer not null default 0,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_name, size_label)
);
alter table public.stock_tracking enable row level security;
create policy "stock_tracking_all_approved" on public.stock_tracking
  for all using (public.is_approved_user())
  with check (public.is_approved_user());`;

type Props = {
  rows: StockTrackingItem[];
  tableMissing?: boolean;
  loadError?: string;
};

type Draft = {
  product_name: string;
  size_label: string;
  quantity: string;
  supplier_name: string;
};

const emptyDraft = (): Draft => ({
  product_name: "",
  size_label: "",
  quantity: "1",
  supplier_name: "",
});

export function StockTrackingView({ rows, tableMissing, loadError }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [filter, setFilter] = useState("");
  const [series, setSeries] = useState<string>("");

  function refresh() {
    router.refresh();
  }

  const seriesList = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) set.add(seriesKey(r.product_name));
    return [...set].filter(Boolean).sort((a, b) => a.localeCompare(b, "tr"));
  }, [rows]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (series && seriesKey(r.product_name) !== series) return false;
      return matchesFlexibleSearch(
        filter,
        r.product_name,
        r.size_label,
        r.supplier_name,
      );
    });
  }, [rows, filter, series]);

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
      const res = await saveStockTrackingAction({
        product_name: draft.product_name,
        size_label: draft.size_label,
        quantity: qty,
        supplier_name: draft.supplier_name || null,
      });
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success(res.success ?? "Eklendi");
      setDraft((d) => ({
        ...emptyDraft(),
        product_name: d.product_name,
        supplier_name: d.supplier_name,
      }));
      refresh();
    });
  }

  function setQty(id: string, quantity: number) {
    startTransition(async () => {
      const res = await setStockTrackingQtyAction({ id, quantity });
      if (res.error) {
        toast.error(res.error);
        return;
      }
      refresh();
    });
  }

  function remove(id: string) {
    if (!window.confirm("Bu stok kalemi silinsin mi?")) return;
    startTransition(async () => {
      const res = await deleteStockTrackingAction(id);
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success("Silindi");
      refresh();
    });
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
      <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold">Yeni stok kalemi</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1.5 lg:col-span-2">
            <Label htmlFor="st-name">Ürün adı</Label>
            <Input
              id="st-name"
              placeholder="Örn. SUNSET 901 HARDAL"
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
              placeholder="Örn. 160x230"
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
            <Label htmlFor="st-firm">Firma (opsiyonel)</Label>
            <Input
              id="st-firm"
              placeholder="Tedarikçi"
              value={draft.supplier_name}
              onChange={(e) =>
                setDraft((d) => ({ ...d, supplier_name: e.target.value }))
              }
            />
          </div>
        </div>
        <div className="mt-3 flex justify-end">
          <Button type="button" onClick={addRow} disabled={pending}>
            <Plus className="size-4" />
            {pending ? "Kaydediliyor…" : "Kalem ekle"}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Input
          className="max-w-sm"
          placeholder="Ürün, ebat veya firma ara…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <div className="flex flex-wrap gap-1.5">
          <Button
            type="button"
            size="sm"
            variant={series === "" ? "default" : "outline"}
            onClick={() => setSeries("")}
          >
            Tümü
          </Button>
          {seriesList.map((s) => (
            <Button
              key={s}
              type="button"
              size="sm"
              variant={series === s ? "default" : "outline"}
              onClick={() => setSeries(s === series ? "" : s)}
            >
              {s}
            </Button>
          ))}
        </div>
        <p className="ml-auto text-xs text-muted-foreground">
          {filtered.length} kalem · {totalQty} adet
          {series ? ` · ${series}` : ""}
        </p>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground shadow-sm">
          Stok kalemi yok. Yukarıdan ürün adı, ebat ve adet ekleyin.
        </div>
      ) : (
        <div className="columns-1 gap-4 md:columns-2 xl:columns-3 2xl:columns-4">
          {/* Seriye göre bloklar; CSS columns ile yan yana yoğun görünüm */}
          {groupBySeries(filtered).map((block) => (
            <div
              key={block.series}
              className="mb-4 break-inside-avoid overflow-hidden rounded-xl border border-border bg-card shadow-sm"
            >
              <div className="bg-cyan-500 px-3 py-1.5 text-xs font-bold tracking-wide text-white">
                {block.series}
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
                      <td className="max-w-[9rem] truncate px-2 py-1 font-medium" title={row.product_name}>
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
                            disabled={pending || row.quantity <= 0}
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
                            disabled={pending}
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

function groupBySeries(items: StockTrackingItem[]) {
  const map = new Map<string, StockTrackingItem[]>();
  for (const item of items) {
    const key = seriesKey(item.product_name) || "DİĞER";
    const list = map.get(key) ?? [];
    list.push(item);
    map.set(key, list);
  }
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], "tr"))
    .map(([series, list]) => ({
      series,
      items: list.sort((a, b) => {
        const n = a.product_name.localeCompare(b.product_name, "tr");
        if (n !== 0) return n;
        return a.size_label.localeCompare(b.size_label, "tr");
      }),
    }));
}
