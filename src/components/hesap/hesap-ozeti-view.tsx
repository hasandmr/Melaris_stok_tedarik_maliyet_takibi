"use client";

import { useMemo, useState } from "react";
import { formatInTimeZone } from "date-fns-tz";
import { tr } from "date-fns/locale";
import * as XLSX from "xlsx";
import { ChevronDown, ChevronLeft, Download } from "lucide-react";
import { toast } from "sonner";
import type { StockMovementRow } from "@/lib/stock-queries";
import { groupRowsByDay, toReportRows } from "@/lib/reports";
import {
  formatDateTimeTR,
  formatMoneyTRY,
  formatNumberTR,
} from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LinkButton } from "@/components/ui/link-button";
import { cn } from "@/lib/utils";

const TZ = "Europe/Istanbul";

export type SupplierBalanceRow = {
  supplierId: string;
  name: string;
  purchased: number;
  purchasedQty: number;
  paid: number;
  total: number;
};

export type HesapStats = {
  totalRemaining: number;
  monthPurchase: number;
  monthQty: number;
  totalPurchases: number;
  totalQty: number;
  totalPaid: number;
  totalInCount: number;
  openInCount: number;
  trend: Array<{ label: string; amount: number; qty: number }>;
  bySupplierDebt: SupplierBalanceRow[];
};

type Props = {
  stats: HesapStats;
  movements: StockMovementRow[];
  isAdminUser: boolean;
};

function dayHeading(dayKey: string): string {
  return formatInTimeZone(
    new Date(`${dayKey}T12:00:00+03:00`),
    TZ,
    "dd.MM.yyyy EEEE",
    { locale: tr },
  );
}

function SummaryTile({
  label,
  value,
  hint,
  danger,
}: {
  label: string;
  value: string;
  hint: string;
  danger?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-1 text-2xl font-semibold tabular-nums",
          danger && "text-destructive",
        )}
      >
        {value}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

export function HesapOzetiView({ stats, movements, isAdminUser }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [search, setSearch] = useState("");

  const selected = useMemo(
    () =>
      stats.bySupplierDebt.find((s) => s.supplierId === selectedId) ?? null,
    [stats.bySupplierDebt, selectedId],
  );

  const supplierRows = useMemo(() => {
    if (!selectedId) return [];
    return toReportRows(
      movements.filter((m) => m.supplier_id === selectedId),
    );
  }, [movements, selectedId]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr-TR");
    return supplierRows.filter((r) => {
      if (fromDate && r.dayKey < fromDate) return false;
      if (toDate && r.dayKey > toDate) return false;
      if (!q) return true;
      return [r.productName, r.customerName, r.note, r.userName]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("tr-TR")
        .includes(q);
    });
  }, [supplierRows, fromDate, toDate, search]);

  const filteredStats = useMemo(() => {
    let qty = 0;
    let amount = 0;
    for (const r of filteredRows) {
      qty += r.quantity;
      amount += r.totalAmount;
    }
    return { qty, amount, lines: filteredRows.length };
  }, [filteredRows]);

  const dayGroups = useMemo(
    () => groupRowsByDay(filteredRows),
    [filteredRows],
  );

  const supplierList = isAdminUser
    ? stats.bySupplierDebt
    : [...stats.bySupplierDebt]
        .filter((s) => s.purchasedQty > 0)
        .sort((a, b) => b.purchasedQty - a.purchasedQty);

  const maxTrend = isAdminUser
    ? Math.max(1, ...stats.trend.map((t) => t.amount))
    : Math.max(1, ...stats.trend.map((t) => t.qty));

  function openSupplier(id: string) {
    setSelectedId(id);
    setFromDate("");
    setToDate("");
    setSearch("");
  }

  function downloadExcel() {
    if (!selected || filteredRows.length === 0) {
      toast.error("İndirilecek satır yok.");
      return;
    }
    const header = isAdminUser
      ? [
          "Tarih",
          "Saat",
          "Ürün",
          "Ad soyad",
          "Adet",
          "Birim ₺",
          "Toplam ₺",
          "Kullanıcı",
          "Not",
        ]
      : ["Tarih", "Saat", "Ürün", "Ad soyad", "Adet", "Kullanıcı", "Not"];
    const body = filteredRows.map((r) =>
      isAdminUser
        ? [
            r.dayKey,
            formatDateTimeTR(r.movedAt),
            r.productName,
            r.customerName,
            r.quantity,
            r.unitPrice,
            r.totalAmount,
            r.userName,
            r.note ?? "",
          ]
        : [
            r.dayKey,
            formatDateTimeTR(r.movedAt),
            r.productName,
            r.customerName,
            r.quantity,
            r.userName,
            r.note ?? "",
          ],
    );
    const sheet = XLSX.utils.aoa_to_sheet([header, ...body]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, selected.name.slice(0, 28));
    const stamp =
      [fromDate, toDate].filter(Boolean).join("_") ||
      formatInTimeZone(new Date(), TZ, "yyyy-MM-dd");
    const safeName = selected.name.replace(/[^\w\-ğüşıöçĞÜŞİÖÇ ]+/gi, "").trim();
    XLSX.writeFile(
      wb,
      `melaris-${safeName || "tedarikci"}-${stamp}-${filteredRows.length}.xlsx`,
    );
    toast.success(`${filteredRows.length} satır Excel’e aktarıldı`);
  }

  if (selected) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mb-1 -ml-2"
              onClick={() => setSelectedId(null)}
            >
              <ChevronLeft className="size-4" />
              Tedarikçi listesi
            </Button>
            <h1 className="text-2xl font-semibold tracking-tight">
              {selected.name}
            </h1>
            <p className="text-sm text-muted-foreground">
              Tedarikçi özeti · günlük siparişler · filtre · Excel
            </p>
          </div>
          {isAdminUser ? (
            <LinkButton href="/odemeler" size="sm">
              Ödeme gir
            </LinkButton>
          ) : null}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryTile
            label="Alınan adet"
            value={`${formatNumberTR(selected.purchasedQty, 3)} adet`}
            hint="Tüm dönem"
          />
          {isAdminUser ? (
            <>
              <SummaryTile
                label="Toplam maliyet"
                value={formatMoneyTRY(selected.purchased)}
                hint="Tüm alış tutarı"
              />
              <SummaryTile
                label="Ödenen"
                value={formatMoneyTRY(selected.paid)}
                hint="Bu tedarikçiye ödemeler"
              />
              <SummaryTile
                label="Kalan borç"
                value={formatMoneyTRY(selected.total)}
                hint="Alış − ödeme"
                danger
              />
            </>
          ) : (
            <SummaryTile
              label="Sipariş satırı"
              value={`${supplierRows.length}`}
              hint="Depo giriş kalemi"
            />
          )}
        </div>

        <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm">
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <Label htmlFor="hoz-from" className="text-xs">
                Başlangıç
              </Label>
              <Input
                id="hoz-from"
                type="date"
                className="h-8 w-[11rem]"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="hoz-to" className="text-xs">
                Bitiş
              </Label>
              <Input
                id="hoz-to"
                type="date"
                className="h-8 w-[11rem]"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
            <Input
              className="h-8 max-w-xs"
              placeholder="Ürün, ad soyad, not ara…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={downloadExcel}
              disabled={filteredRows.length === 0}
            >
              <Download className="size-4" />
              Excel ({filteredRows.length})
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Filtreli görünüm: {filteredStats.lines} satır ·{" "}
            {formatNumberTR(filteredStats.qty, 3)} adet
            {isAdminUser
              ? ` · ${formatMoneyTRY(filteredStats.amount)}`
              : ""}
          </p>
        </div>

        {dayGroups.length === 0 ? (
          <div className="rounded-2xl border border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground shadow-sm">
            {supplierRows.length === 0
              ? "Bu tedarikçiye ait alış kaydı yok."
              : "Filtreye uyan kayıt yok."}
          </div>
        ) : (
          <div className="space-y-2">
            {dayGroups.map((g, index) => (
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
                      {g.rows.length} kalem ·{" "}
                      {formatNumberTR(g.totalQty, 3)} adet
                    </p>
                  </div>
                  {isAdminUser ? (
                    <p className="shrink-0 text-sm font-semibold tabular-nums">
                      {formatMoneyTRY(g.totalAmount)}
                    </p>
                  ) : null}
                </summary>
                <div className="overflow-x-auto border-t border-border">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/20 text-left text-muted-foreground">
                        <th className="p-3 font-medium">Saat</th>
                        <th className="p-3 font-medium">Ürün</th>
                        <th className="p-3 font-medium">Ad soyad</th>
                        <th className="p-3 text-right font-medium">Adet</th>
                        {isAdminUser ? (
                          <th className="p-3 text-right font-medium">Tutar</th>
                        ) : null}
                        <th className="p-3 font-medium">Kullanıcı</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.rows.map((r) => (
                        <tr key={r.id} className="border-b last:border-0">
                          <td className="p-3 tabular-nums text-muted-foreground">
                            {formatDateTimeTR(r.movedAt)}
                          </td>
                          <td className="p-3 font-medium">{r.productName}</td>
                          <td className="p-3">{r.customerName || "—"}</td>
                          <td className="p-3 text-right tabular-nums">
                            {formatNumberTR(r.quantity, 3)}
                          </td>
                          {isAdminUser ? (
                            <td className="p-3 text-right tabular-nums">
                              {formatMoneyTRY(r.totalAmount)}
                            </td>
                          ) : null}
                          <td className="p-3 text-muted-foreground">
                            {r.userName}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Hesap Özeti</h1>
          <p className="text-sm text-muted-foreground">
            {isAdminUser
              ? "Alış ve ödeme özeti · tedarikçiye tıklayınca detay"
              : "Alış adet özeti · tedarikçiye tıklayınca detay"}
          </p>
        </div>
        <div className="flex gap-2">
          {isAdminUser ? (
            <LinkButton href="/odemeler" size="sm">
              Ödeme gir
            </LinkButton>
          ) : null}
          <LinkButton href="/raporlar" variant="outline" size="sm">
            {isAdminUser ? "Ekstre / Raporlar" : "Raporlar"}
          </LinkButton>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {isAdminUser ? (
          <>
            <SummaryTile
              label="Kalan borç"
              value={formatMoneyTRY(stats.totalRemaining)}
              hint="Alış − ödemeler"
              danger
            />
            <SummaryTile
              label="Bu ay alış"
              value={formatMoneyTRY(stats.monthPurchase)}
              hint="Ay başından beri sipariş"
            />
            <SummaryTile
              label="Toplam alış"
              value={formatMoneyTRY(stats.totalPurchases)}
              hint="Tüm dönem siparişleri"
            />
            <SummaryTile
              label="Toplam ödenen"
              value={formatMoneyTRY(stats.totalPaid)}
              hint="Tüm tedarikçi ödemeleri"
            />
          </>
        ) : (
          <>
            <SummaryTile
              label="Bu ay alış"
              value={`${formatNumberTR(stats.monthQty, 3)} adet`}
              hint="Ay başından beri sipariş"
            />
            <SummaryTile
              label="Toplam alış"
              value={`${formatNumberTR(stats.totalQty, 3)} adet`}
              hint="Tüm dönem siparişleri"
            />
            <SummaryTile
              label="Alış hareketi"
              value={`${stats.totalInCount}`}
              hint="Toplam depo giriş satırı"
            />
            <SummaryTile
              label="Son 7 gün"
              value={`${stats.openInCount} hareket`}
              hint="Yakın dönem giriş"
            />
          </>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <h2 className="mb-1 font-semibold">
            {isAdminUser ? "Tedarikçi bakiyeleri" : "Tedarikçiye göre adet"}
          </h2>
          <p className="mb-3 text-xs text-muted-foreground">
            Detay için bir tedarikçiye tıklayın
          </p>
          <ul className="space-y-2">
            {supplierList.length === 0 && (
              <li className="text-sm text-muted-foreground">Kayıt yok.</li>
            )}
            {supplierList.map((s) => (
              <li key={s.supplierId}>
                <button
                  type="button"
                  onClick={() => openSupplier(s.supplierId)}
                  className="w-full rounded-xl bg-[var(--melaris-soft)] px-3 py-2 text-left transition-colors hover:bg-[var(--melaris-soft)]/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{s.name}</span>
                    <span
                      className={cn(
                        "font-semibold tabular-nums",
                        isAdminUser && "text-destructive",
                      )}
                    >
                      {isAdminUser
                        ? formatMoneyTRY(s.total)
                        : `${formatNumberTR(s.purchasedQty, 3)} adet`}
                    </span>
                  </div>
                  {isAdminUser ? (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Alış {formatMoneyTRY(s.purchased)} · Ödenen{" "}
                      {formatMoneyTRY(s.paid)} ·{" "}
                      {formatNumberTR(s.purchasedQty, 3)} adet
                    </p>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-4 border-t border-border pt-3 text-sm">
            <div className="flex justify-between">
              <span>{isAdminUser ? "Net kalan borç" : "Toplam adet"}</span>
              <span
                className={cn(
                  "font-semibold tabular-nums",
                  isAdminUser && "text-destructive",
                )}
              >
                {isAdminUser
                  ? formatMoneyTRY(stats.totalRemaining)
                  : `${formatNumberTR(stats.totalQty, 3)} adet`}
              </span>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <h2 className="mb-3 font-semibold">
            {isAdminUser ? "Alış trendi (6 ay)" : "Alış adet trendi (6 ay)"}
          </h2>
          <div className="flex h-40 items-end gap-2">
            {stats.trend.map((t) => {
              const value = isAdminUser ? t.amount : t.qty;
              return (
                <div
                  key={t.label}
                  className="flex flex-1 flex-col items-center gap-1"
                >
                  <div
                    className="w-full rounded-t bg-[var(--melaris-brand)]"
                    style={{
                      height: `${Math.max(6, (value / maxTrend) * 100)}%`,
                    }}
                    title={
                      isAdminUser
                        ? formatMoneyTRY(t.amount)
                        : `${formatNumberTR(t.qty, 3)} adet`
                    }
                  />
                  <span className="text-[10px] capitalize text-muted-foreground">
                    {t.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
