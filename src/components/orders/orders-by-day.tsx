"use client";

import { useMemo, useState, useTransition } from "react";
import { formatInTimeZone } from "date-fns-tz";
import { tr } from "date-fns/locale";
import { CalendarClock, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import type { StockMovementRow } from "@/lib/stock-queries";
import { groupRowsByDay, toReportRows, type ReportRow } from "@/lib/reports";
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
  if (isAdminUser) return true;
  if (!currentUserId) return false;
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

  const groups = useMemo(
    () => groupRowsByDay(toReportRows(movements)),
    [movements],
  );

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

  if (groups.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground shadow-sm">
        Henüz alış kaydı yok.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        Bir güne ait tüm kalemleri veya seçtiklerinizi başka bir güne taşıyabilirsiniz.
        {isAdminUser
          ? " Yönetici olarak tüm kayıtları düzenleyebilirsiniz."
          : " Yalnızca kendi oluşturduğunuz siparişlerin tarihini değiştirebilirsiniz."}
      </p>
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
                <p className="font-medium capitalize">{dayHeading(g.dayKey)}</p>
                <p className="text-xs text-muted-foreground">
                  {g.rows.length} kalem · {formatNumberTR(g.totalQty, 3)} adet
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
                      disabled={pending}
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={pending || editableIds.length === 0}
                    onClick={() => applyDates(editableIds, targetDay)}
                  >
                    <CalendarClock className="size-3.5" />
                    Günün tümünü taşı
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={pending || selectedInDay.length === 0}
                    onClick={() => applyDates(selectedInDay, targetDay)}
                  >
                    Seçilenleri taşı ({selectedInDay.length})
                  </Button>
                  <label className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      className="size-3.5 rounded border-input"
                      checked={allSelected}
                      onChange={(e) =>
                        toggleDay(editableRows, e.target.checked)
                      }
                      disabled={pending || editableIds.length === 0}
                    />
                    Günün hepsini seç
                  </label>
                </div>
              ) : null}

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="w-10 p-3 font-medium">
                        <span className="sr-only">Seç</span>
                      </th>
                      <th className="p-3 font-medium">Saat</th>
                      <th className="p-3 font-medium">Ad soyad</th>
                      <th className="p-3 font-medium">Ürün</th>
                      <th className="p-3 font-medium">Tedarikçi</th>
                      <th className="p-3 font-medium">Not</th>
                      <th className="p-3 text-right font-medium">Adet</th>
                      <th className="p-3 text-right font-medium">Tutar</th>
                      <th className="p-3 font-medium">Durum</th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.rows.map((r) => {
                      const time =
                        formatDateTimeTR(r.movedAt).split(" ").pop() ?? "—";
                      const editable = canEditRow(
                        r,
                        currentUserId,
                        isAdminUser,
                      );
                      return (
                        <tr key={r.id} className="border-b last:border-0">
                          <td className="p-3 align-middle">
                            {editable ? (
                              <input
                                type="checkbox"
                                className="size-3.5 rounded border-input"
                                checked={selected.has(r.id)}
                                onChange={(e) =>
                                  toggleRow(r.id, e.target.checked)
                                }
                                disabled={pending}
                                aria-label={`${r.productName} seç`}
                              />
                            ) : (
                              <span className="block size-3.5" aria-hidden />
                            )}
                          </td>
                          <td className="p-3 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                            {time}
                          </td>
                          <td className="p-3 font-medium">
                            {r.customerName || "—"}
                          </td>
                          <td className="p-3 font-medium">{r.productName}</td>
                          <td className="p-3">{r.supplierName}</td>
                          <td className="max-w-[220px] truncate p-3 text-muted-foreground">
                            {r.note ?? "—"}
                          </td>
                          <td className="p-3 text-right tabular-nums">
                            {formatNumberTR(r.quantity, 3)}
                          </td>
                          <td className="p-3 text-right font-medium tabular-nums">
                            {formatMoneyTRY(r.totalAmount)}
                          </td>
                          <td className="p-3">
                            <Badge variant="secondary">Depoya alındı</Badge>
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
  );
}
