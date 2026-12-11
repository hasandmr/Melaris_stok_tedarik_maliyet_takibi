import { isSupabaseConfigured } from "@/lib/env";
import { istanbulDayBounds } from "@/lib/reports";
import type { StockMovement } from "@/types/database";

export type StockMovementRow = StockMovement & {
  products?: {
    id: string;
    name: string;
    stock_qty: number;
    area_m2: number | null;
    unit_price_per_m2: number | null;
    purchase_price?: number;
  } | null;
  suppliers?: { id: string; name: string } | null;
  profiles?: { id: string; full_name: string; email: string } | null;
};

const SELECT_FULL =
  "*, products(id, name, stock_qty, area_m2, unit_price_per_m2, purchase_price), suppliers(id, name), profiles!stock_movements_created_by_fkey(id, full_name, email)";
const SELECT_FALLBACK =
  "*, products(id, name, stock_qty, area_m2, unit_price_per_m2, purchase_price), suppliers(id, name)";

export async function listStockMovements(options?: {
  q?: string;
  supplierId?: string;
  productId?: string;
  userId?: string;
  type?: string;
  fromDate?: string;
  toDate?: string;
  limit?: number;
}): Promise<StockMovementRow[]> {
  if (!isSupabaseConfigured()) return [];
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const applyFilters = (query: any) => {
    let q = query;
    if (options?.supplierId) q = q.eq("supplier_id", options.supplierId);
    if (options?.productId) q = q.eq("product_id", options.productId);
    if (options?.userId) q = q.eq("created_by", options.userId);
    if (options?.type) q = q.eq("movement_type", options.type);
    if (options?.fromDate) {
      const { startIso } = istanbulDayBounds(options.fromDate);
      q = q.gte("moved_at", startIso);
    }
    if (options?.toDate) {
      // Ertesi İstanbul günü 00:00 hariç — ms/timezone kaymasıyla önceki gün sızmaz
      const { endExclusiveIso } = istanbulDayBounds(options.toDate);
      q = q.lt("moved_at", endExclusiveIso);
    }
    if (options?.q?.trim()) {
      const term = options.q.trim().replace(/[%_,]/g, " ").slice(0, 100);
      if (term) q = q.ilike("product_name_snapshot", `%${term}%`);
    }
    return q;
  };

  const query = applyFilters(
    supabase
      .from("stock_movements")
      .select(SELECT_FULL)
      .order("moved_at", { ascending: false })
      .limit(options?.limit ?? 100),
  );

  const { data, error } = await query;
  if (error) {
    const fallback = applyFilters(
      supabase
        .from("stock_movements")
        .select(SELECT_FALLBACK)
        .order("moved_at", { ascending: false })
        .limit(options?.limit ?? 100),
    );
    const { data: data2 } = await fallback;
    return (data2 as StockMovementRow[]) ?? [];
  }
  return data as StockMovementRow[];
}

/** Depo girişleri; ters kayıtla iptal edilenleri hariç tutar. */
export async function listActivePurchaseMovements(
  limit = 200,
  options?: {
    fromDate?: string;
    toDate?: string;
    supplierId?: string;
    userId?: string;
  },
): Promise<StockMovementRow[]> {
  const movements = await listStockMovements({
    type: "in",
    limit,
    fromDate: options?.fromDate,
    toDate: options?.toDate,
    supplierId: options?.supplierId,
    userId: options?.userId,
  });
  if (movements.length === 0 || !isSupabaseConfigured()) return movements;

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const ids = movements.map((m) => m.id);
  const { data: reversals } = await supabase
    .from("stock_movements")
    .select("reverses_movement_id")
    .eq("movement_type", "reversal")
    .in("reverses_movement_id", ids);

  const reversed = new Set(
    (reversals ?? [])
      .map((r) => r.reverses_movement_id as string | null)
      .filter(Boolean),
  );
  return movements.filter((m) => !reversed.has(m.id));
}

export async function getDashboardStockStats() {
  if (!isSupabaseConfigured()) {
    return { totalQty: 0, totalCost: 0 };
  }
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data } = await supabase
    .from("products")
    .select("stock_qty, purchase_price")
    .eq("is_active", true);
  let totalQty = 0;
  let totalCost = 0;
  for (const p of data ?? []) {
    const qty = Number(p.stock_qty) || 0;
    totalQty += qty;
    totalCost += qty * (Number(p.purchase_price) || 0);
  }
  return { totalQty, totalCost };
}
