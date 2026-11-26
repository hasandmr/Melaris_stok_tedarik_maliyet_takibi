"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter, usePathname } from "next/navigation";
import * as XLSX from "xlsx";
import type { Profile, Supplier } from "@/types/database";
import { STOCK_TYPE_LABELS, type StockMovementType } from "@/types/database";
import type { ReportRow } from "@/lib/reports";
import {
  groupRowsByDay,
  resolvePresetRange,
  summarizeRows,
  type ReportPreset,
} from "@/lib/reports";
import { formatDateTR, formatMoneyTRY, formatNumberTR } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type Props = {
  rows: ReportRow[];
  suppliers: Supplier[];
  users: Pick<Profile, "id" | "full_name" | "email">[];
  filters: {
    preset: ReportPreset;
    from: string;
    to: string;
    supplierId: string;
    q: string;
    type: string;
    userId: string;
    view: "daily" | "monthly";
  };
};

function MovementRowsTable({
  rows,
  showDate,
}: {
  rows: ReportRow[];
  showDate?: boolean;
}) {
  const totals = summarizeRows(rows);
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            {showDate && <TableHead>Tarih</TableHead>}
            <TableHead>Kullanıcı</TableHead>
            <TableHead>Tedarikçi</TableHead>
            <TableHead>Stok Kodu</TableHead>
            <TableHead className="text-right">m²</TableHead>
            <TableHead className="text-right">Birim ₺</TableHead>
            <TableHead className="text-right">Total</TableHead>
            <TableHead className="text-right">Adet</TableHead>
            <TableHead className="text-right">Toplam m²</TableHead>
            <TableHead className="text-right">Toplam Tutar</TableHead>
            <TableHead>Tür</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={showDate ? 11 : 10}
                className="py-8 text-center text-muted-foreground"
              >
                Bu aralıkta hareket yok.
              </TableCell>
            </TableRow>
          ) : (
            rows.map((r) => (
              <TableRow key={r.id}>
                {showDate && (
                  <TableCell className="whitespace-nowrap text-xs">
                    {formatDateTR(r.movedAt)}
                  </TableCell>
                )}
                <TableCell className="text-sm">{r.userName}</TableCell>
                <TableCell className="text-sm">{r.supplierName}</TableCell>
                <TableCell className="font-medium">{r.productName}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {r.areaM2 != null ? formatNumberTR(r.areaM2, 4) : "—"}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {r.unitPricePerM2 != null
                    ? formatMoneyTRY(r.unitPricePerM2)
                    : "—"}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatMoneyTRY(r.unitPrice)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatNumberTR(r.quantity, 3)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {r.totalM2 != null ? formatNumberTR(r.totalM2, 4) : "—"}
                </TableCell>
                <TableCell className="text-right tabular-nums font-medium">
                  {formatMoneyTRY(r.totalAmount)}
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className="font-normal">
                    {STOCK_TYPE_LABELS[r.movementType as StockMovementType] ??
                      r.movementType}
                  </Badge>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
        {rows.length > 0 && (
          <TableFooter>
            <TableRow>
              <TableCell colSpan={showDate ? 6 : 5} className="font-medium">
                Toplam
              </TableCell>
              <TableCell />
              <TableCell className="text-right tabular-nums font-medium">
                {formatNumberTR(totals.totalQty, 3)}
              </TableCell>
              <TableCell className="text-right tabular-nums font-medium">
                {formatNumberTR(totals.totalM2, 4)}
              </TableCell>
              <TableCell className="text-right tabular-nums font-medium">
                {formatMoneyTRY(totals.totalAmount)}
              </TableCell>
              <TableCell />
            </TableRow>
          </TableFooter>
        )}
      </Table>
    </div>
  );
}

export function ReportsView({ rows, suppliers, users, filters }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [preset, setPreset] = useState<ReportPreset>(filters.preset);
  const [from, setFrom] = useState(filters.from);
  const [to, setTo] = useState(filters.to);
  const totals = useMemo(() => summarizeRows(rows), [rows]);
  const dayGroups = useMemo(() => groupRowsByDay(rows), [rows]);

  useEffect(() => {
    setPreset(filters.preset);
    setFrom(filters.from);
    setTo(filters.to);
  }, [filters.preset, filters.from, filters.to]);

  function onPresetChange(next: ReportPreset) {
    setPreset(next);
    if (next === "custom") return;
    const range = resolvePresetRange(next);
    setFrom(range.from);
    setTo(range.to);
  }

  function onDateChange(which: "from" | "to", value: string) {
    setPreset("custom");
    if (which === "from") setFrom(value);
    else setTo(value);
  }

  function applyForm(formData: FormData) {
    const params = new URLSearchParams();
    const nextPreset = String(formData.get("preset") || preset || "custom");
    const nextFrom = String(formData.get("from") || from || "");
    const nextTo = String(formData.get("to") || to || "");
    // Tarihler her zaman URL’de — sunucu bunları esas alır
    params.set("preset", nextPreset);
    params.set("view", String(formData.get("view") || filters.view));
    if (nextFrom) params.set("from", nextFrom);
    if (nextTo) params.set("to", nextTo);
    const supplier = String(formData.get("supplier") || "");
    const q = String(formData.get("q") || "").trim();
    const type = String(formData.get("type") || "");
    const userId = String(formData.get("user") || "");
    if (supplier) params.set("supplier", supplier);
    if (q) params.set("q", q);
    if (type) params.set("type", type);
    if (userId) params.set("user", userId);
    startTransition(() => {
      router.push(`${pathname}?${params.toString()}`);
    });
  }

  function setView(view: "daily" | "monthly") {
    const params = new URLSearchParams();
    params.set("preset", filters.preset);
    params.set("view", view);
    params.set("from", filters.from);
    params.set("to", filters.to);
    if (filters.supplierId) params.set("supplier", filters.supplierId);
    if (filters.q) params.set("q", filters.q);
    if (filters.type) params.set("type", filters.type);
    if (filters.userId) params.set("user", filters.userId);
    startTransition(() => {
      router.push(`${pathname}?${params.toString()}`);
    });
  }

  function exportExcel() {
    const header = [
      "Tarih",
      "Kullanıcı",
      "Tedarikçi",
      "Stok Kodu",
      "m²",
      "Birim ₺",
      "Total",
      "Adet",
      "Toplam m²",
      "Toplam Tutar",
      "Tür",
    ];
    const body = rows.map((r) => [
      formatDateTR(r.movedAt),
      r.userName,
      r.supplierName,
      r.productName,
      r.areaM2 ?? "",
      r.unitPricePerM2 ?? "",
      r.unitPrice,
      r.quantity,
      r.totalM2 ?? "",
      r.totalAmount,
      STOCK_TYPE_LABELS[r.movementType as StockMovementType] ?? r.movementType,
    ]);
    const footer = [
      "",
      "",
      "",
      "",
      "",
      "Adet",
      "",
      totals.totalQty,
      totals.totalM2,
      totals.totalAmount,
      "",
    ];
    const sheet = XLSX.utils.aoa_to_sheet([header, ...body, footer]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, "MELARİS");
    XLSX.writeFile(
      wb,
      `melaris-rapor-${filters.from}_${filters.to}.xlsx`,
    );
  }

  function exportPdf() {
    window.print();
  }

  return (
    <div className="space-y-6">
      <form
        className="grid gap-3 rounded-xl border border-border bg-card p-4 print:hidden md:grid-cols-2 xl:grid-cols-4"
        action={(fd) => applyForm(fd)}
      >
        <div className="space-y-1.5">
          <Label htmlFor="preset">Dönem</Label>
          <select
            id="preset"
            name="preset"
            value={preset}
            onChange={(e) => onPresetChange(e.target.value as ReportPreset)}
            className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
          >
            <option value="today">Bugün</option>
            <option value="week">Son 7 gün</option>
            <option value="month">Bu ay</option>
            <option value="year">Bu yıl</option>
            <option value="custom">Özel aralık</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="from">Başlangıç</Label>
          <Input
            id="from"
            name="from"
            type="date"
            value={from}
            onChange={(e) => onDateChange("from", e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="to">Bitiş</Label>
          <Input
            id="to"
            name="to"
            type="date"
            value={to}
            onChange={(e) => onDateChange("to", e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="supplier">Tedarikçi</Label>
          <select
            id="supplier"
            name="supplier"
            defaultValue={filters.supplierId}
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
        <div className="space-y-1.5">
          <Label htmlFor="q">Stok kodu</Label>
          <Input
            id="q"
            name="q"
            placeholder="Ürün / stok kodu ara"
            defaultValue={filters.q}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="type">Hareket türü</Label>
          <select
            id="type"
            name="type"
            defaultValue={filters.type}
            className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
          >
            <option value="">Tümü</option>
            {Object.entries(STOCK_TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="user">Kullanıcı</Label>
          <select
            id="user"
            name="user"
            defaultValue={filters.userId}
            className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
          >
            <option value="">Tümü</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name}
              </option>
            ))}
          </select>
        </div>
        <input type="hidden" name="view" value={filters.view} />
        <div className="flex items-end gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? "Uygulanıyor…" : "Filtrele"}
          </Button>
        </div>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant={filters.view === "daily" ? "default" : "outline"}
            onClick={() => setView("daily")}
          >
            Günlük
          </Button>
          <Button
            type="button"
            size="sm"
            variant={filters.view === "monthly" ? "default" : "outline"}
            onClick={() => setView("monthly")}
          >
            Aylık (günlere göre)
          </Button>
        </div>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" onClick={exportExcel}>
            Excel
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={exportPdf}>
            PDF / Yazdır
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3 print:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Toplam adet</p>
          <p className="text-2xl font-semibold tabular-nums">
            {formatNumberTR(totals.totalQty, 3)}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Toplam m²</p>
          <p className="text-2xl font-semibold tabular-nums">
            {formatNumberTR(totals.totalM2, 4)}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Toplam tutar</p>
          <p className="text-2xl font-semibold tabular-nums">
            {formatMoneyTRY(totals.totalAmount)}
          </p>
        </div>
      </div>

      <div className="print:block">
        <p className="mb-2 hidden text-sm text-muted-foreground print:block">
          Melaris Halı rapor · {formatDateTR(filters.from)} –{" "}
          {formatDateTR(filters.to)}
        </p>

        {filters.view === "daily" ? (
          <div className="rounded-xl border border-border bg-card">
            <MovementRowsTable rows={rows} showDate />
          </div>
        ) : (
          <div className="space-y-3">
            {dayGroups.length === 0 ? (
              <div className="rounded-xl border border-border bg-card p-8 text-center text-muted-foreground">
                Bu aralıkta hareket yok.
              </div>
            ) : (
              dayGroups.map((g) => (
                <details
                  key={g.dayKey}
                  className="group rounded-xl border border-border bg-card open:shadow-sm"
                  open={dayGroups.length <= 3}
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
                    <span className="font-medium">{g.label}</span>
                    <span className="text-sm text-muted-foreground tabular-nums">
                      {formatNumberTR(g.totalQty, 3)} adet ·{" "}
                      {formatMoneyTRY(g.totalAmount)}
                    </span>
                  </summary>
                  <div className="border-t border-border">
                    <MovementRowsTable rows={g.rows} />
                  </div>
                </details>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
