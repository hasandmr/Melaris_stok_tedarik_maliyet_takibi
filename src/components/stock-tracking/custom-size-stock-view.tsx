"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { StockTrackingItem } from "@/types/database";
import {
  CUSTOM_SIZE_QUALITY,
  displayCustomSizeNote,
  withCustomSizeNote,
} from "@/lib/custom-size-stock";
import { runMutation } from "@/lib/client-mutation";
import { matchesFlexibleSearch } from "@/lib/search";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Props = {
  rows: StockTrackingItem[];
  suppliers: string[];
  /** Sayfa yüklenirken taşınan kalem sayısı (bilgi) */
  retaggedCount?: number;
};

type Draft = {
  supplier_name: string;
  product_name: string;
  size_label: string;
  quantity: string;
  note: string;
};

const emptyDraft = (): Draft => ({
  supplier_name: "",
  product_name: "",
  size_label: "",
  quantity: "1",
  note: "",
});

export function CustomSizeStockView({
  rows: serverRows,
  suppliers: initialSuppliers,
  retaggedCount = 0,
}: Props) {
  const [pending, startTransition] = useTransition();
  const [rows, setRows] = useState(serverRows);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [supplierFilter, setSupplierFilter] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    setRows(serverRows);
  }, [serverRows]);

  useEffect(() => {
    if (retaggedCount > 0) {
      toast.success(
        `${retaggedCount} kalem Stok Takibi’nden Özel ebat’a taşındı`,
      );
    }
  }, [retaggedCount]);

  const supplierOptions = useMemo(() => {
    const set = new Set<string>([
      ...initialSuppliers,
      ...(rows.map((r) => r.supplier_name).filter(Boolean) as string[]),
    ]);
    return [...set].sort((a, b) => a.localeCompare(b, "tr"));
  }, [initialSuppliers, rows]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (supplierFilter && (r.supplier_name ?? "") !== supplierFilter) {
        return false;
      }
      return matchesFlexibleSearch(
        search,
        r.product_name,
        r.size_label,
        r.note,
        r.supplier_name,
      );
    });
  }, [rows, supplierFilter, search]);

  const totalQty = useMemo(
    () => filtered.reduce((s, r) => s + (Number(r.quantity) || 0), 0),
    [filtered],
  );

  function addRow() {
    if (!draft.supplier_name.trim()) {
      toast.error("Önce tedarikçi seçin");
      return;
    }
    if (!draft.product_name.trim()) {
      toast.error("Ürün adı gerekli");
      return;
    }
    if (!draft.size_label.trim()) {
      toast.error("Ebat gerekli");
      return;
    }
    const qty = Math.floor(Number(draft.quantity));
    if (!Number.isFinite(qty) || qty < 0) {
      toast.error("Adet geçersiz");
      return;
    }
    startTransition(async () => {
      const res = await runMutation("saveCustomSizeStock", {
        product_name: draft.product_name.trim(),
        size_label: draft.size_label.trim(),
        quantity: qty,
        supplier_name: draft.supplier_name.trim(),
        note: draft.note.trim() || null,
      });
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success(res.success ?? "Özel ebat eklendi");
      const supplier = draft.supplier_name;
      const savedId =
        typeof res.id === "string" && res.id ? res.id : `tmp-ozel-${Date.now()}`;
      setDraft({ ...emptyDraft(), supplier_name: supplier });
      setSupplierFilter(supplier);
      setRows((list) => [
        {
          id: savedId,
          product_name: draft.product_name.trim(),
          size_label: draft.size_label.trim(),
          quantity: qty,
          supplier_name: draft.supplier_name.trim(),
          quality_name: CUSTOM_SIZE_QUALITY,
          note: withCustomSizeNote(draft.note.trim() || null),
          sort_order: 0,
          created_by: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        ...list,
      ]);
      // Kalıcı kayıt için sayfayı tazeleyerek sunucu listesini al
      window.setTimeout(() => {
        window.location.assign("/ozel-ebat-stok-takibi");
      }, 400);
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
    if (!window.confirm("Bu özel ebat kalemi silinsin mi?")) return;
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

  return (
    <div className="space-y-4">
      <div className="grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm md:grid-cols-[12rem_1fr_8rem_6rem_1fr_auto]">
        <div className="space-y-1.5">
          <Label htmlFor="ozel-supplier">Tedarikçi</Label>
          <select
            id="ozel-supplier"
            className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
            value={draft.supplier_name}
            onChange={(e) => {
              const v = e.target.value;
              setDraft((d) => ({ ...d, supplier_name: v }));
              setSupplierFilter(v);
            }}
          >
            <option value="">Seçin…</option>
            {supplierOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ozel-name">Ürün adı</Label>
          <Input
            id="ozel-name"
            placeholder="Manuel ürün adı"
            value={draft.product_name}
            onChange={(e) =>
              setDraft((d) => ({ ...d, product_name: e.target.value }))
            }
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ozel-size">Ebat</Label>
          <Input
            id="ozel-size"
            placeholder="120x250"
            value={draft.size_label}
            onChange={(e) =>
              setDraft((d) => ({ ...d, size_label: e.target.value }))
            }
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ozel-qty">Adet</Label>
          <Input
            id="ozel-qty"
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
          <Label htmlFor="ozel-note">Açıklama</Label>
          <Input
            id="ozel-note"
            placeholder="Opsiyonel not"
            value={draft.note}
            onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))}
          />
        </div>
        <div className="flex items-end">
          <Button type="button" onClick={addRow} disabled={pending}>
            <Plus className="size-4" />
            {pending ? "Kaydediliyor…" : "Ekle"}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Input
          className="max-w-xs"
          placeholder="Ara…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <span className="text-[11px] font-medium text-muted-foreground">
          Tedarikçi filtresi:
        </span>
        <Button
          type="button"
          size="sm"
          variant={supplierFilter === "" ? "default" : "outline"}
          onClick={() => setSupplierFilter("")}
        >
          Tümü
        </Button>
        {supplierOptions.map((s) => (
          <Button
            key={s}
            type="button"
            size="sm"
            variant={supplierFilter === s ? "default" : "outline"}
            onClick={() =>
              setSupplierFilter((cur) => (cur === s ? "" : s))
            }
          >
            {s}
          </Button>
        ))}
        <p className="ml-auto text-xs text-muted-foreground">
          {filtered.length} kalem · {totalQty} adet
        </p>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
          Henüz özel ebat kaydı yok. Tedarikçi seçip kalem ekleyin.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-muted-foreground">
                <th className="p-3 font-medium">Tedarikçi</th>
                <th className="p-3 font-medium">Ürün adı</th>
                <th className="p-3 font-medium">Ebat</th>
                <th className="p-3 text-right font-medium">Adet</th>
                <th className="p-3 font-medium">Açıklama</th>
                <th className="p-3 font-medium">İşlem</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} className="border-b last:border-0">
                  <td className="p-3">{r.supplier_name || "—"}</td>
                  <td className="p-3 font-medium">{r.product_name}</td>
                  <td className="p-3 tabular-nums">{r.size_label}</td>
                  <td className="p-2">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="size-7 p-0"
                        disabled={pending || r.quantity <= 0}
                        onClick={() =>
                          setQty(r.id, Math.max(0, r.quantity - 1))
                        }
                      >
                        <Minus className="size-3.5" />
                      </Button>
                      <span className="min-w-[2rem] text-center tabular-nums font-semibold">
                        {r.quantity}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="size-7 p-0"
                        disabled={pending}
                        onClick={() => setQty(r.id, r.quantity + 1)}
                      >
                        <Plus className="size-3.5" />
                      </Button>
                    </div>
                  </td>
                  <td className="max-w-[220px] truncate p-3 text-muted-foreground">
                    {displayCustomSizeNote(r.note) || "—"}
                  </td>
                  <td className="p-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={pending}
                      onClick={() => remove(r.id)}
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
      )}
    </div>
  );
}
