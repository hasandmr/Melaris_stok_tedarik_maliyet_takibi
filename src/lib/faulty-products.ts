import { isSupabaseConfigured } from "@/lib/env";
import type { FaultyProductTracking } from "@/types/database";
import {
  istanbulMonthBounds,
  istanbulMonthKey,
} from "@/lib/return-dates";

export type FaultyListResult = {
  rows: FaultyProductTracking[];
  tableMissing: boolean;
  error?: string;
};

export {
  istanbulMonthKey,
  istanbulMonthBounds,
  shiftMonthKey,
} from "@/lib/return-dates";

function isMissingTable(message?: string, code?: string) {
  const msg = message ?? "";
  return (
    /relation .*faulty_product_tracking.* does not exist/i.test(msg) ||
    /could not find the table/i.test(msg) ||
    (/faulty_product_tracking/i.test(msg) && /schema cache/i.test(msg)) ||
    code === "42P01" ||
    code === "PGRST205"
  );
}

/** Kayıt ayı (İstanbul) — created_at üzerinden. */
export function faultyRecordMonthKey(row: {
  created_at: string;
}): string {
  const d = new Date(row.created_at);
  if (Number.isNaN(d.getTime())) return istanbulMonthKey();
  return istanbulMonthKey(d);
}

/**
 * Aylık liste veya isim araması.
 * `nameQuery` doluysa tüm aylarda müşteri / ürün / telefon arar.
 */
export async function listFaultyProductTracking(options?: {
  monthKey?: string;
  nameQuery?: string;
  limit?: number;
}): Promise<FaultyListResult> {
  if (!isSupabaseConfigured()) {
    return { rows: [], tableMissing: false };
  }

  const limit = options?.limit ?? 2000;
  const nameQuery = options?.nameQuery?.trim() ?? "";

  try {
    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    let query = supabase
      .from("faulty_product_tracking")
      .select("*")
      .order("completed", { ascending: true })
      .order("created_at", { ascending: false })
      .limit(limit);

    if (nameQuery.length >= 2) {
      // Müşteri adı öncelikli; ürün adında da ara
      const pattern = `%${nameQuery}%`;
      query = query.or(
        `customer_name.ilike."${pattern}",product_name.ilike."${pattern}"`,
      );
    } else if (options?.monthKey && /^\d{4}-\d{2}$/.test(options.monthKey)) {
      const { from, to } = istanbulMonthBounds(options.monthKey);
      query = query
        .gte("created_at", `${from}T00:00:00+03:00`)
        .lte("created_at", `${to}T23:59:59.999+03:00`);
    }

    const { data, error } = await query;

    if (error) {
      return {
        rows: [],
        tableMissing: isMissingTable(error.message, error.code),
        error: isMissingTable(error.message, error.code)
          ? undefined
          : error.message,
      };
    }

    return {
      rows: (data as FaultyProductTracking[]) ?? [],
      tableMissing: false,
    };
  } catch (e) {
    return {
      rows: [],
      tableMissing: false,
      error: e instanceof Error ? e.message : "Yüklenemedi",
    };
  }
}

/** Kayıt olan ay anahtarları (yeniden eskiye). */
export async function listFaultyMonths(): Promise<{
  months: string[];
  tableMissing: boolean;
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { months: [], tableMissing: false };
  }

  try {
    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("faulty_product_tracking")
      .select("created_at")
      .order("created_at", { ascending: false })
      .limit(5000);

    if (error) {
      return {
        months: [],
        tableMissing: isMissingTable(error.message, error.code),
        error: isMissingTable(error.message, error.code)
          ? undefined
          : error.message,
      };
    }

    const set = new Set<string>();
    for (const row of data ?? []) {
      const key = faultyRecordMonthKey({
        created_at: String(row.created_at ?? ""),
      });
      if (/^\d{4}-\d{2}$/.test(key)) set.add(key);
    }
    const months = [...set].sort((a, b) => b.localeCompare(a));
    const current = istanbulMonthKey();
    if (!months.includes(current)) months.unshift(current);
    return { months, tableMissing: false };
  } catch (e) {
    return {
      months: [],
      tableMissing: false,
      error: e instanceof Error ? e.message : "Yüklenemedi",
    };
  }
}
