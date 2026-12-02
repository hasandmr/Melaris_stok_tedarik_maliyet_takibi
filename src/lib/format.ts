import { formatInTimeZone } from "date-fns-tz";
import { tr } from "date-fns/locale";

const TZ = "Europe/Istanbul";

export function formatDateTR(value: string | Date | null | undefined): string {
  if (!value) return "—";
  // YYYY-MM-DD → İstanbul öğleni (UTC gece yarısı kayması olmasın)
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return formatInTimeZone(
      new Date(`${value}T12:00:00+03:00`),
      TZ,
      "dd.MM.yyyy",
      { locale: tr },
    );
  }
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return formatInTimeZone(date, TZ, "dd.MM.yyyy", { locale: tr });
}

export function formatDateTimeTR(
  value: string | Date | null | undefined,
): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return formatInTimeZone(date, TZ, "dd.MM.yyyy HH:mm", { locale: tr });
}

export function formatMoneyTRY(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency: "TRY",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatMoneyUSD(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatNumberTR(
  value: number | null | undefined,
  digits = 2,
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("tr-TR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  }).format(value);
}
