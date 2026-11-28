"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Grid3X3, List, Search, ShoppingCart } from "lucide-react";
import type { ProductWithSupplier } from "@/lib/products";
import { useCart } from "@/lib/cart";
import { normalizeCustomerName } from "@/lib/customer-name";
import { matchesFlexibleSearch } from "@/lib/search";
import { formatMoneyTRY, formatNumberTR } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

function QtyStepper({
  qty,
  onAdd,
  onDec,
  onInc,
}: {
  qty: number;
  onAdd: () => void;
  onDec: () => void;
  onInc: () => void;
}) {
  if (qty <= 0) {
    return (
      <Button size="sm" type="button" onClick={onAdd}>
        <ShoppingCart className="size-3.5" />
        Ekle
      </Button>
    );
  }
  return (
    <div className="flex items-center gap-1.5">
      <Button type="button" size="icon-sm" variant="outline" onClick={onDec}>
        −
      </Button>
      <span className="min-w-12 text-center text-sm font-medium tabular-nums">
        {formatNumberTR(qty, 0)} adet
      </span>
      <Button type="button" size="icon-sm" variant="outline" onClick={onInc}>
        +
      </Button>
    </div>
  );
}

export function CatalogView({
  products,
  supplierName,
  supplierId,
  mode = "purchase",
  backHref = "/satin-alma",
  backLabel = "← Tedarikçiler",
}: {
  products: ProductWithSupplier[];
  supplierName: string | null;
  supplierId: string | null;
  mode?: "purchase" | "browse";
  backHref?: string;
  backLabel?: string;
}) {
  void mode;
  const { addItem, setQty, findLine, count, openCart } = useCart();
  const [q, setQ] = useState("");
  const [stockFilter, setStockFilter] = useState<"all" | "in" | "out">("all");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [qualities, setQualities] = useState<string>("");
  /** Ürün kartındaki ad-soyad taslağı */
  const [nameDrafts, setNameDrafts] = useState<Record<string, string>>({});

  const qualityOptions = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.quality_name) set.add(p.quality_name);
    }
    return [...set].sort((a, b) => a.localeCompare(b, "tr"));
  }, [products]);

  const filtered = useMemo(() => {
    return products.filter((p) => {
      if (qualities && p.quality_name !== qualities) return false;
      if (stockFilter === "in" && Number(p.stock_qty) <= 0) return false;
      if (stockFilter === "out" && Number(p.stock_qty) > 0) return false;
      return matchesFlexibleSearch(
        q,
        p.name,
        p.quality_name,
        p.size_label,
      );
    });
  }, [products, q, qualities, stockFilter]);

  function cartPayload(p: ProductWithSupplier, customerName: string) {
    return {
      productId: p.id,
      name: p.name,
      supplierId: p.supplier_id,
      supplierName: p.suppliers?.name ?? "—",
      unitPrice: Number(p.purchase_price) || 0,
      areaM2: p.area_m2 != null ? Number(p.area_m2) : null,
      customerName,
    };
  }

  function draftName(productId: string) {
    return nameDrafts[productId] ?? "";
  }

  function setDraftName(productId: string, value: string) {
    setNameDrafts((prev) => ({ ...prev, [productId]: value }));
  }

  function handleAdd(p: ProductWithSupplier) {
    const customerName = normalizeCustomerName(draftName(p.id));
    if (!customerName) {
      toast.error("Bu halı kim adına? Ad soyad girin.");
      return;
    }
    addItem(cartPayload(p, customerName), 1);
    toast.success(`${customerName} · sepete eklendi`);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href={backHref}
            className="text-sm text-[var(--melaris-brand-dark)] underline-offset-4 hover:underline"
          >
            {backLabel}
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            {supplierName ?? (mode === "browse" ? "Ürün Kataloğu" : "Satın Alma")}
          </h1>
          <p className="text-sm text-muted-foreground">
            Toplam {products.length} ürün · her kaleme müşteri ad soyadı girin
            {q || qualities || stockFilter !== "all"
              ? ` · ${filtered.length} gösteriliyor`
              : ""}
          </p>
        </div>
        <div className="flex gap-2">
          <LinkButton href="/raporlar" variant="outline" size="sm">
            Raporlar
          </LinkButton>
          <Button
            type="button"
            size="sm"
            className="relative"
            onClick={openCart}
          >
            <ShoppingCart className="size-4" />
            Sepetim
            {count > 0 && (
              <span className="ml-1 rounded-full bg-white/20 px-1.5 text-xs">
                {count}
              </span>
            )}
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Örn. mutfak antrasit 100x · tire/nokta fark etmez"
            className="border-[var(--melaris-brand)]/40 pl-9 focus-visible:ring-[var(--melaris-brand)]"
          />
        </div>
        <select
          value={qualities}
          onChange={(e) => setQualities(e.target.value)}
          className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm"
        >
          <option value="">Tüm Kaliteler</option>
          {qualityOptions.map((qName) => (
            <option key={qName} value={qName}>
              {qName}
            </option>
          ))}
        </select>
        <select
          value={stockFilter}
          onChange={(e) =>
            setStockFilter(e.target.value as "all" | "in" | "out")
          }
          className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm"
        >
          <option value="all">Tüm Stok</option>
          <option value="in">Stokta</option>
          <option value="out">Stok yok</option>
        </select>
        <div className="flex gap-1">
          <Button
            type="button"
            size="icon-sm"
            variant={view === "grid" ? "default" : "outline"}
            onClick={() => setView("grid")}
          >
            <Grid3X3 className="size-4" />
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant={view === "list" ? "default" : "outline"}
            onClick={() => setView("list")}
          >
            <List className="size-4" />
          </Button>
        </div>
      </div>

      {view === "grid" ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {filtered.map((p) => {
            const customerName = normalizeCustomerName(draftName(p.id));
            const line = customerName ? findLine(p.id, customerName) : undefined;
            const qty = line?.quantity ?? 0;
            return (
              <article
                key={p.id}
                className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
              >
                <div className="relative flex h-36 items-center justify-center bg-[var(--melaris-soft)]">
                  <span className="text-3xl font-bold text-[var(--melaris-brand)]/40">
                    {(p.quality_name ?? p.name).slice(0, 2).toUpperCase()}
                  </span>
                  <Badge
                    className={`absolute top-2 right-2 ${
                      Number(p.stock_qty) > 0
                        ? "bg-emerald-600 text-white"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {Number(p.stock_qty) > 0 ? "Stokta" : "Yok"}
                  </Badge>
                </div>
                <div className="space-y-2 p-4">
                  <h3 className="font-semibold leading-snug">
                    {p.quality_name ?? "Ürün"}
                  </h3>
                  <p className="truncate text-xs text-muted-foreground">
                    {p.name}
                  </p>
                  <div className="space-y-1 text-xs text-muted-foreground">
                    {p.size_label && <p>Ebat: {p.size_label}</p>}
                    {p.area_m2 != null && (
                      <p>m²: {formatNumberTR(Number(p.area_m2), 4)}</p>
                    )}
                    <p>Stok: {formatNumberTR(Number(p.stock_qty), 3)}</p>
                  </div>
                  <div className="flex items-start justify-between gap-2 pt-1">
                    <p className="text-lg font-bold text-[var(--melaris-brand-dark)]">
                      {formatMoneyTRY(Number(p.purchase_price))}
                      <span className="text-xs font-normal text-muted-foreground">
                        {" "}
                        / Adet
                      </span>
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Input
                      value={draftName(p.id)}
                      onChange={(e) => setDraftName(p.id, e.target.value)}
                      placeholder="Ad soyad (kim adına)"
                      className="h-8 text-sm"
                      aria-label="Müşteri ad soyad"
                    />
                    <QtyStepper
                      qty={qty}
                      onAdd={() => handleAdd(p)}
                      onDec={() => {
                        if (!line) return;
                        setQty(line.lineId, line.quantity - 1);
                      }}
                      onInc={() => {
                        if (!line) {
                          handleAdd(p);
                          return;
                        }
                        setQty(line.lineId, line.quantity + 1);
                      }}
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="p-3">Stok kodu</th>
                <th className="p-3">Kalite</th>
                <th className="p-3">Ebat</th>
                <th className="p-3 text-right">m²</th>
                <th className="p-3 text-right">Fiyat</th>
                <th className="p-3 text-right">Stok</th>
                <th className="min-w-[10rem] p-3">Ad soyad</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => {
                const customerName = normalizeCustomerName(draftName(p.id));
                const line = customerName
                  ? findLine(p.id, customerName)
                  : undefined;
                const qty = line?.quantity ?? 0;
                return (
                  <tr key={p.id} className="border-b last:border-0">
                    <td className="p-3 font-medium">{p.name}</td>
                    <td className="p-3">{p.quality_name ?? "—"}</td>
                    <td className="p-3">{p.size_label ?? "—"}</td>
                    <td className="p-3 text-right tabular-nums">
                      {p.area_m2 != null
                        ? formatNumberTR(Number(p.area_m2), 4)
                        : "—"}
                    </td>
                    <td className="p-3 text-right font-semibold text-[var(--melaris-brand-dark)] tabular-nums">
                      {formatMoneyTRY(Number(p.purchase_price))}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {formatNumberTR(Number(p.stock_qty), 3)}
                    </td>
                    <td className="p-2">
                      <Input
                        value={draftName(p.id)}
                        onChange={(e) => setDraftName(p.id, e.target.value)}
                        placeholder="Ad soyad (kim adına)"
                        className="h-8 text-sm"
                        aria-label="Müşteri ad soyad"
                      />
                    </td>
                    <td className="p-3 text-right">
                      <QtyStepper
                        qty={qty}
                        onAdd={() => handleAdd(p)}
                        onDec={() => {
                          if (!line) return;
                          setQty(line.lineId, line.quantity - 1);
                        }}
                        onInc={() => {
                          if (!line) {
                            handleAdd(p);
                            return;
                          }
                          setQty(line.lineId, line.quantity + 1);
                        }}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {filtered.length === 0 && (
        <p className="py-12 text-center text-sm text-muted-foreground">
          Filtreye uygun ürün yok.
          {supplierId ? "" : " Tedarikçi seçmek için Satın Alma’ya gidin."}
        </p>
      )}
    </div>
  );
}
