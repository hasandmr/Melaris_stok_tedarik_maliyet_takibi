import { isSupabaseConfigured } from "@/lib/env";
import type { StockTrackingItem } from "@/types/database";

export { seriesKey } from "@/lib/stock-tracking-utils";

export type StockTrackingListResult = {
  rows: StockTrackingItem[];
  tableMissing: boolean;
  error?: string;
};

function isMissingTable(error: { message?: string; code?: string }) {
  const msg = error.message ?? "";
  return (
    /relation .*stock_tracking.* does not exist/i.test(msg) ||
    /could not find the table/i.test(msg) ||
    error.code === "42P01" ||
    error.code === "PGRST205"
  );
}

/** Supabase varsayılan 1000 satır sınırını aşmak için sayfalı çeker. */
export async function listStockTracking(
  limit = 10000,
): Promise<StockTrackingListResult> {
  if (!isSupabaseConfigured()) {
    return { rows: [], tableMissing: false };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const pageSize = 1000;
  const rows: StockTrackingItem[] = [];

  for (let from = 0; from < limit; from += pageSize) {
    const to = Math.min(from + pageSize - 1, limit - 1);
    const { data, error } = await supabase
      .from("stock_tracking")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("product_name", { ascending: true })
      .order("size_label", { ascending: true })
      .range(from, to);

    if (error) {
      return {
        rows: [],
        tableMissing: isMissingTable(error),
        error: isMissingTable(error) ? undefined : error.message,
      };
    }
    const chunk = (data as StockTrackingItem[]) ?? [];
    rows.push(...chunk);
    if (chunk.length < pageSize) break;
  }

  return { rows, tableMissing: false };
}
