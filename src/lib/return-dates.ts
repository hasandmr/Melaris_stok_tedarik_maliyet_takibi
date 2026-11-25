import { formatInTimeZone } from "date-fns-tz";

const TZ = "Europe/Istanbul";

export function istanbulMonthKey(date = new Date()): string {
  return formatInTimeZone(date, TZ, "yyyy-MM");
}

/** YYYY-MM → ayın ilk/son günü (İstanbul). */
export function istanbulMonthBounds(monthKey: string): {
  from: string;
  to: string;
} {
  const [y, m] = monthKey.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, "0");
  return {
    from: `${y}-${mm}-01`,
    to: `${y}-${mm}-${String(lastDay).padStart(2, "0")}`,
  };
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  const yy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${yy}-${mm}`;
}

export function daysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}
