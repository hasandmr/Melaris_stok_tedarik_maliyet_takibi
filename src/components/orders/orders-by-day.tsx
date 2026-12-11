"use client";

import { useMemo, useState, useTransition } from "react";
import { formatInTimeZone } from "date-fns-tz";
import { tr } from "date-fns/locale";
import * as XLSX from "xlsx";
import { CalendarClock, ChevronDown, Download } from "lucide-react";
import { toast } from "sonner";
import type { StockMovementRow } from "@/lib/stock-queries";
import {
  groupRowsByDay,
  toReportRows,
  type ReportRow,
} from "@/lib/reports";
import { runMutation } from "@/lib/client-mutation";
import {
  formatDateTimeTR,
  formatMoneyTRY,
  formatNumberTR,
} from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const TZ = "Europe/Istanbul";

type Props = {
  movements: StockMovementRow[];
  currentUserId: string | null;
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

function canEditRow(
  row: ReportRow,
  currentUserId: string | null,
  isAdminUser: boolean,
): boolean {
  if (!currentUserId) return false;
  if (isAdminUser) return true;
  return row.createdBy === currentUserId;
}

export function OrdersByDay({
  movements,
  currentUserId,
  isAdminUser,
}: Props) {
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [targetByDay, setTargetByDay] = useState<Record<string, string>>({});
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [supplier, setSupplier] = useState("");
  const [search, setSearch] = useState("");

  const allRows = useMemo(() => toReportRows(movements), [movements]);

  const supplierOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of allRows) {
      if (r.supplierName && r.supplierName !== "—") set.add(r.supplierName);
    }
    return [...set].sort((a, b) => a.localeCompare(b, "tr"));
  }, [allRows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr-TR");
    return allRows.filter((r) => {
      if (fromDate && r.dayKey < fromDate) return false;
      if (toDate && r.dayKey > toDate) return false;
      if (supplier && r.supplierName !== supplier) return false;
      if (!q) return true;
      return [r.productName, r.customerName, r.note, r.userName, r.supplierName]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("tr-TR")
        .includes(q);
    });
  }, [allRows, fromDate, toDate, supplier, search]);

  const groups = useMemo(
    () => groupRowsByDay(filteredRows),
    [filteredRows],
  );

  function downloadExcel() {
    if (filteredRows.length === 0) {
      toast.error("İndirilecek satır yok. Filtreleri gevşetin.");
      return;
    }
    const header = [
      "Tarih",
      "Saat",
      "Tedarikçi",
      "Ürün",
      "Ad soyad",
      "Adet",
      "Birim ₺",
      "Toplam ₺",
      "Kullanıcı",
      "Not",
    ];
    const body = filteredRows.map((r) => [
      r.dayKey,
      formatDateTimeTR(r.movedAt),
      r.supplierName,
      r.productName,
      r.customerName,
      r.quantity,
      r.unitPrice,
      r.totalAmount,
      r.userName,
      r.note ?? "",
    ]);
    const sheet = XLSX.utils.aoa_to_sheet([header, ...body]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, "Siparişler");
    const stamp =
      [fromDate, toDate].filter(Boolean).join("_") ||
      formatInTimeZone(new Date(), TZ, "yyyy-MM-dd");
    XLSX.writeFile(
      wb,
      `melaris-siparisler-${stamp}-${filteredRows.length}.xlsx`,
    );
    toast.success(`${filteredRows.length} satır Excel’e aktarıldı`);
  }

  function toggleRow(id: string, checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function toggleDay(rows: ReportRow[], checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const r of rows) {
        if (!canEditRow(r, currentUserId, isAdminUser)) continue;
        if (checked) next.add(r.id);
        else next.delete(r.id);
      }
      return next;
    });
  }

  function applyDates(ids: string[], targetDay: string) {
    if (!targetDay) {
      toast.error("Hedef gün seçin");
      return;
    }
    if (ids.length === 0) {
      toast.error("Güncellenecek kalem seçin");
      return;
    }
    startTransition(async () => {
      const res = await runMutation("updateOrderMovedAt", {
        ids,
        targetDay,
      });
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success(res.success ?? "Tarihler güncellendi");
      setSelected(new Set());
      window.location.reload();
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm">
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <Label htmlFor="ord-from" className="text-xs">
              Başlangıç
            </Label>
            <Input
              id="ord-from"
              type="date"
              className="h-8 w-[11rem]"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="ord-to" className="text-xs">
              Bitiş
            </Label>
            <Input
              id="ord-to"
              type="date"
              className="h-8 w-[11rem]"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="ord-sup" className="text-xs">
              Tedarikçi
            </Label>
            <select
              id="ord-sup"
              className="h-8 min-w-[10rem] rounded-lg border border-input bg-transparent px-2.5 text-sm"
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
            >
              <option value="">Tümü</option>
              {supplierOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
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
          Bir güne ait tüm kalemleri veya seçtiklerinizi başka bir güne
          taşıyabilirsiniz
          {isAdminUser
            ? " (yönetici: tüm kalemler)"
            : " (yalnızca kendi kayıtlarınız)"}
          {" · "}
          Excel yalnızca filtrelenmiş satırları indirir
        </p>
      </div>

      {groups.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground shadow-sm">
          {allRows.length === 0
            ? "Henüz alış kaydı yok."
            : "Filtreye uyan kayıt yok. Tarih veya tedarikçiyi gevşetin."}
        </div>
      ) : (
        <div className="space-y-2">
          {groups.map((g, index) => {
            const editableRows = g.rows.filter((r) =>
              canEditRow(r, currentUserId, isAdminUser),
            );
            const editableIds = editableRows.map((r) => r.id);
            const selectedInDay = editableIds.filter((id) => selected.has(id));
            const allSelected =
              editableIds.length > 0 &&
              selectedInDay.length === editableIds.length;
            const targetDay = targetByDay[g.dayKey] ?? g.dayKey;

            return (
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
                      {g.rows.length} kalem · {formatNumberTR(g.totalQty, 3)}{" "}
                      adet
                      {editableRows.length < g.rows.length
                        ? ` · ${editableRows.length} düzenlenebilir`
                        : null}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold tabular-nums">
                    {formatMoneyTRY(g.totalAmount)}
                  </p>
                </summary>

                <div className="border-t border-border">
                  {editableIds.length > 0 ? (
                    <div className="flex flex-wrap items-end gap-3 border-b border-border bg-muted/30 px-4 py-3">
                      <div className="space-y-1">
                        <Label
                          htmlFor={`day-target-${g.dayKey}`}
                          className="text-xs"
                        >
                          Yeni sipariş günü
                        </Label>
                        <Input
                          id={`day-target-${g.dayKey}`}
                          type="date"
                          className="h-8 w-[11rem]"
                          value={targetDay}
                          onChange={(e) =>
                            setTargetByDay((prev) => ({
                              ...prev,
                              [g.dayKey]: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() =>
                          toggleDay(g.rows, !allSelected)
                        }
                      >
                        {allSelected ? "Seçimi kaldır" : "Günün hepsini seç"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={pending || selectedInDay.length === 0}
                        onClick={() => applyDates(selectedInDay, targetDay)}
                      >
                        <CalendarClock className="size-4" />
                        Seçilenleri taşı ({selectedInDay.length})
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={pending}
                        onClick={() => applyDates(editableIds, targetDay)}
                      >
                        Günün tümünü taşı
                      </Button>
                    </div>
                  ) : null}

                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b bg-muted/20 text-left text-muted-foreground">
                          <th className="w-10 p-3" />
                          <th className="p-3 font-medium">Saat</th>
                          <th className="p-3 font-medium">Tedarikçi</th>
                          <th className="p-3 font-medium">Ürün</th>
                          <th className="p-3 font-medium">Ad soyad</th>
                          <th className="p-3 text-right font-medium">Adet</th>
                          <th className="p-3 text-right font-medium">Tutar</th>
                          <th className="p-3 font-medium">Kullanıcı</th>
                        </tr>
                      </thead>
                      <tbody>
                        {g.rows.map((r) => {
                          const editable = canEditRow(
                            r,
                            currentUserId,
                            isAdminUser,
                          );
                          return (
                            <tr
                              key={r.id}
                              className="border-b last:border-0"
                            >
                              <td className="p-3">
                                {editable ? (
                                  <input
                                    type="checkbox"
                                    checked={selected.has(r.id)}
                                    onChange={(e) =>
                                      toggleRow(r.id, e.target.checked)
                                    }
                                    aria-label="Seç"
                                  />
                                ) : (
                                  <Badge variant="secondary">—</Badge>
                                )}
                              </td>
                              <td className="p-3 tabular-nums text-muted-foreground">
                                {formatDateTimeTR(r.movedAt)}
                              </td>
                              <td className="p-3">{r.supplierName}</td>
                              <td className="p-3 font-medium">
                                {r.productName}
                              </td>
                              <td className="p-3">{r.customerName || "—"}</td>
                              <td className="p-3 text-right tabular-nums">
                                {formatNumberTR(r.quantity, 3)}
                              </td>
                              <td className="p-3 text-right tabular-nums">
                                {formatMoneyTRY(r.totalAmount)}
                              </td>
                              <td className="p-3 text-muted-foreground">
                                {r.userName}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </details>
            );
          })}
        </div>
      )}
    </div>
  );
}
