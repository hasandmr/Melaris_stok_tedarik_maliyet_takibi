import { isSupabaseConfigured } from "@/lib/env";
import { getCachedStockTracking } from "@/lib/data-cache";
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
    const rows = (await getCachedStockTracking()) as StockTrackingItem[];
    return { rows, tableMissing: false };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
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
}
