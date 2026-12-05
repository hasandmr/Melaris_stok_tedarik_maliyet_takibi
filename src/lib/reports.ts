import { formatInTimeZone } from "date-fns-tz";
import { resolveCustomerName } from "@/lib/customer-name";
import type { StockMovementRow } from "@/lib/stock-queries";

const TZ = "Europe/Istanbul";

export type ReportPreset =
  | "today"
  | "week"
  | "month"
  | "year"
  | "custom";

export type ReportRow = {
  id: string;
  movedAt: string;
  dayKey: string;
  supplierName: string;
  productName: string;
  areaM2: number | null;
  unitPricePerM2: number | null;
  unitPrice: number;
  quantity: number;
  totalM2: number | null;
  totalAmount: number;
  movementType: string;
  userName: string;
  note: string | null;
  customerName: string;
  createdBy: string | null;
};

/** İstanbul takvim gününü değiştirir; saat/dakika/saniye korunur. */
export function remapMovedAtToIstanbulDay(
  iso: string,
  newDayKey: string,
): string {
  const timePart = formatInTimeZone(new Date(iso), TZ, "HH:mm:ss");
  return new Date(`${newDayKey}T${timePart}+03:00`).toISOString();
}

export type DayGroup = {
  dayKey: string;
  label: string;
  rows: ReportRow[];
  totalQty: number;
  totalAmount: number;
  totalM2: number;
};

export function istanbulTodayIsoDate(): string {
  return formatInTimeZone(new Date(), TZ, "yyyy-MM-dd");
}

export function shiftIstanbulDate(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00+03:00`);
  d.setTime(d.getTime() + days * 86_400_000);
  return formatInTimeZone(d, TZ, "yyyy-MM-dd");
}

/** YYYY-MM-DD → İstanbul gün başı ve ertesi gün başı (ISO UTC, bitiş hariç). */
export function istanbulDayBounds(isoDate: string): {
  startIso: string;
  endIso: string;
  /** Ertesi İstanbul günü 00:00 — sorguda .lt() ile kullanın */
  endExclusiveIso: string;
} {
  const start = new Date(`${isoDate}T00:00:00+03:00`);
  const end = new Date(`${isoDate}T23:59:59.999+03:00`);
  const next = shiftIstanbulDate(isoDate, 1);
  const endExclusive = new Date(`${next}T00:00:00+03:00`);
  return {
    startIso: start.toISOString(),
    endIso: end.toISOString(),
    endExclusiveIso: endExclusive.toISOString(),
  };
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Formdan gelen YYYY-MM-DD aralığını doğrula; ters ise düzelt. */
export function normalizeDateRange(
  from?: string,
  to?: string,
): { from: string; to: string } | null {
  if (!from || !to || !ISO_DAY.test(from) || !ISO_DAY.test(to)) return null;
  return from <= to ? { from, to } : { from: to, to: from };
}

export function resolvePresetRange(
  preset: ReportPreset,
  from?: string,
  to?: string,
): { from: string; to: string } {
  const today = istanbulTodayIsoDate();
  const explicit = normalizeDateRange(from, to);

  // URL/formdan gelen tarihler her zaman öncelikli (25–26 seçilip “Bu ay” kalsa bile)
  if (explicit) return explicit;

  if (preset === "today") return { from: today, to: today };
  if (preset === "week") {
    return { from: shiftIstanbulDate(today, -6), to: today };
  }
  if (preset === "month") {
    return { from: `${today.slice(0, 7)}-01`, to: today };
  }
  if (preset === "year") {
    return { from: `${today.slice(0, 4)}-01-01`, to: today };
  }
  return { from: today, to: today };
}

/** Görünen İstanbul günü filtre aralığında mı? */
export function rowInDateRange(
  row: Pick<ReportRow, "dayKey">,
  from: string,
  to: string,
): boolean {
  return row.dayKey >= from && row.dayKey <= to;
}

export function toReportRows(movements: StockMovementRow[]): ReportRow[] {
  return movements.map((m) => {
    const area =
      m.products?.area_m2 != null ? Number(m.products.area_m2) : null;
    const qty = Number(m.quantity) || 0;
    const unitPerM2 =
      m.products?.unit_price_per_m2 != null
        ? Number(m.products.unit_price_per_m2)
        : null;
    return {
      id: m.id,
      movedAt: m.moved_at,
      dayKey: formatInTimeZone(new Date(m.moved_at), TZ, "yyyy-MM-dd"),
      supplierName: m.suppliers?.name ?? "—",
      productName: m.product_name_snapshot,
      areaM2: area,
      unitPricePerM2: unitPerM2,
      unitPrice: Number(m.unit_price) || 0,
      quantity: qty,
      totalM2: area != null ? area * qty : null,
      totalAmount: Number(m.total_amount) || 0,
      movementType: m.movement_type,
      userName: m.profiles?.full_name ?? "—",
      note: m.note,
      customerName: resolveCustomerName(m),
      createdBy: m.created_by ?? null,
    };
  });
}

export function summarizeRows(rows: ReportRow[]) {
  let totalQty = 0;
  let totalAmount = 0;
  let totalM2 = 0;
  for (const r of rows) {
    totalQty += r.quantity;
    totalAmount += r.totalAmount;
    totalM2 += r.totalM2 ?? 0;
  }
  return { totalQty, totalAmount, totalM2 };
}

export function groupRowsByDay(rows: ReportRow[]): DayGroup[] {
  const map = new Map<string, ReportRow[]>();
  for (const r of rows) {
    const list = map.get(r.dayKey) ?? [];
    list.push(r);
    map.set(r.dayKey, list);
  }
  const keys = [...map.keys()].sort((a, b) => b.localeCompare(a));
  return keys.map((dayKey) => {
    const dayRows = map.get(dayKey)!;
    const s = summarizeRows(dayRows);
    const label = formatInTimeZone(
      new Date(`${dayKey}T12:00:00+03:00`),
      TZ,
      "dd.MM.yyyy",
    );
    return {
      dayKey,
      label,
      rows: dayRows,
      totalQty: s.totalQty,
      totalAmount: s.totalAmount,
      totalM2: s.totalM2,
    };
  });
}
