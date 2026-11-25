import { isSupabaseConfigured } from "@/lib/env";
import {
  istanbulMonthBounds,
  istanbulMonthKey,
} from "@/lib/return-dates";
import type { ReturnTracking } from "@/types/database";

export type ReturnsListResult = {
  rows: ReturnTracking[];
  tableMissing: boolean;
  error?: string;
};

export {
  daysInMonth,
  istanbulMonthBounds,
  istanbulMonthKey,
  shiftMonthKey,
} from "@/lib/return-dates";

export async function listReturnTracking(options?: {
  monthKey?: string;
  limit?: number;
}): Promise<ReturnsListResult> {
  if (!isSupabaseConfigured()) {
    return { rows: [], tableMissing: false };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  let query = supabase
    .from("return_tracking")
    .select(
      "id, received_on, carrier, customer_name, product_name, sizes, quantity, desi, approved, completed, note, created_by, created_at, updated_at",
    )
    .order("received_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(options?.limit ?? 2000);

  if (options?.monthKey && /^\d{4}-\d{2}$/.test(options.monthKey)) {
    const { from, to } = istanbulMonthBounds(options.monthKey);
    query = query.gte("received_on", from).lte("received_on", to);
  }

  const { data, error } = await query;

  if (error) {
    const msg = error.message ?? "";
    const missing =
      /relation .*return_tracking.* does not exist/i.test(msg) ||
      /could not find the table/i.test(msg) ||
      error.code === "42P01" ||
      error.code === "PGRST205";
    return {
      rows: [],
      tableMissing: missing,
      error: missing ? undefined : msg,
    };
  }

  return { rows: (data as ReturnTracking[]) ?? [], tableMissing: false };
}

/** Kayıt olan ay anahtarları (yeniden eskiye), tabloda yoksa []. */
export async function listReturnMonths(): Promise<{
  months: string[];
  tableMissing: boolean;
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { months: [], tableMissing: false };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("return_tracking")
    .select("received_on")
    .order("received_on", { ascending: false })
    .limit(5000);

  if (error) {
    const msg = error.message ?? "";
    const missing =
      /relation .*return_tracking.* does not exist/i.test(msg) ||
      /could not find the table/i.test(msg) ||
      error.code === "42P01" ||
      error.code === "PGRST205";
    return {
      months: [],
      tableMissing: missing,
      error: missing ? undefined : msg,
    };
  }

  const set = new Set<string>();
  for (const row of data ?? []) {
    const d = String(row.received_on ?? "").slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(d)) set.add(d);
  }
  const months = [...set].sort((a, b) => b.localeCompare(a));
  const current = istanbulMonthKey();
  if (!months.includes(current)) months.unshift(current);
  return { months, tableMissing: false };
}
