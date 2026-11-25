import { isSupabaseConfigured } from "@/lib/env";
import type { ReturnTracking } from "@/types/database";

export type ReturnsListResult = {
  rows: ReturnTracking[];
  tableMissing: boolean;
  error?: string;
};

export async function listReturnTracking(
  limit = 500,
): Promise<ReturnsListResult> {
  if (!isSupabaseConfigured()) {
    return { rows: [], tableMissing: false };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("return_tracking")
    .select("*")
    .order("received_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);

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
