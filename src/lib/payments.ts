import { isSupabaseConfigured } from "@/lib/env";
import type { SupplierPayment } from "@/types/database";

export type SupplierPaymentRow = SupplierPayment & {
  suppliers?: { id: string; name: string } | null;
};

function isMissingPaymentsTable(message?: string) {
  return /supplier_payments/i.test(message ?? "") && /does not exist|schema cache/i.test(message ?? "");
}

/** Tedarikçi ödemelerini listeler (yeniden eskiye). */
export async function listSupplierPayments(
  limit = 200,
): Promise<{ rows: SupplierPaymentRow[]; tableMissing?: boolean }> {
  if (!isSupabaseConfigured()) return { rows: [] };
  try {
    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("supplier_payments")
      .select("*, suppliers(id, name)")
      .order("paid_at", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) {
      return {
        rows: [],
        tableMissing: isMissingPaymentsTable(error.message),
      };
    }
    return { rows: (data as SupplierPaymentRow[]) ?? [] };
  } catch {
    return { rows: [] };
  }
}

/** Tedarikçi başına ödeme toplamı. */
export async function sumPaymentsBySupplier(): Promise<{
  bySupplier: Map<string, number>;
  total: number;
  tableMissing?: boolean;
}> {
  const bySupplier = new Map<string, number>();
  let total = 0;
  if (!isSupabaseConfigured()) return { bySupplier, total };

  try {
    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    const pageSize = 1000;
    for (let from = 0; from < 100_000; from += pageSize) {
      const { data, error } = await supabase
        .from("supplier_payments")
        .select("supplier_id, amount")
        .range(from, from + pageSize - 1);
      if (error) {
        return {
          bySupplier,
          total,
          tableMissing: isMissingPaymentsTable(error.message),
        };
      }
      if (!data?.length) break;
      for (const row of data) {
        const sid = row.supplier_id as string;
        const amt = Number(row.amount) || 0;
        bySupplier.set(sid, (bySupplier.get(sid) ?? 0) + amt);
        total += amt;
      }
      if (data.length < pageSize) break;
    }
    return { bySupplier, total };
  } catch {
    return { bySupplier, total };
  }
}
