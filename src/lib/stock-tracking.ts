import { isSupabaseConfigured } from "@/lib/env";
import type { StockTrackingItem } from "@/types/database";

export { seriesKey } from "@/lib/stock-tracking-utils";

export type StockTrackingListResult = {
  rows: StockTrackingItem[];
  tableMissing: boolean;
  error?: string;
};

export async function listStockTracking(): Promise<StockTrackingListResult> {
  if (!isSupabaseConfigured()) {
    return { rows: [], tableMissing: false };
  }

  try {
    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    const pageSize = 1000;
    const rows: StockTrackingItem[] = [];

    for (let from = 0; from < 10000; from += pageSize) {
      const { data, error } = await supabase
        .from("stock_tracking")
        .select(
          "id, product_name, size_label, quantity, supplier_name, quality_name, note, sort_order, created_at, updated_at",
        )
        .order("sort_order", { ascending: true })
        .order("product_name", { ascending: true })
        .order("size_label", { ascending: true })
        .range(from, from + pageSize - 1);

      if (error) {
        const msg = error.message ?? "";
        if (/quality_name/i.test(msg)) {
          const retry = await supabase
            .from("stock_tracking")
            .select(
              "id, product_name, size_label, quantity, supplier_name, note, sort_order, created_at, updated_at",
            )
            .order("sort_order", { ascending: true })
            .order("product_name", { ascending: true })
            .order("size_label", { ascending: true })
            .range(from, from + pageSize - 1);
          if (retry.error) {
            const m = retry.error.message ?? "";
            const missing =
              /relation .*stock_tracking.* does not exist/i.test(m) ||
              /could not find the table/i.test(m) ||
              /42P01|PGRST205/i.test(m);
            return {
              rows: [],
              tableMissing: missing,
              error: missing ? undefined : m,
            };
          }
          const chunk = (retry.data as StockTrackingItem[]) ?? [];
          rows.push(...chunk);
          if (chunk.length < pageSize) break;
          continue;
        }
        const missing =
          /relation .*stock_tracking.* does not exist/i.test(msg) ||
          /could not find the table/i.test(msg) ||
          /42P01|PGRST205/i.test(msg);
        return {
          rows: [],
          tableMissing: missing,
          error: missing ? undefined : msg,
        };
      }

      const chunk = (data as StockTrackingItem[]) ?? [];
      rows.push(...chunk);
      if (chunk.length < pageSize) break;
    }

    return { rows, tableMissing: false };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { rows: [], tableMissing: false, error: msg };
  }
}
