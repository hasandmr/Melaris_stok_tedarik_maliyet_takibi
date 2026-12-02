import { isSupabaseConfigured } from "@/lib/env";
import type { FaultyProductTracking } from "@/types/database";

export type FaultyListResult = {
  rows: FaultyProductTracking[];
  tableMissing: boolean;
  error?: string;
};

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

/** Açık kayıtlar üstte, tamamlananlar altta; her grupta yeniden eskiye. */
export async function listFaultyProductTracking(
  limit = 2000,
): Promise<FaultyListResult> {
  if (!isSupabaseConfigured()) {
    return { rows: [], tableMissing: false };
  }

  try {
    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("faulty_product_tracking")
      .select("*")
      .order("completed", { ascending: true })
      .order("created_at", { ascending: false })
      .limit(limit);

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
