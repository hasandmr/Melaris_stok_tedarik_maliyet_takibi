import { isSupabaseConfigured } from "@/lib/env";
import type { StockMovement } from "@/types/database";

export type StockMovementRow = StockMovement & {
  products?: { id: string; name: string; stock_qty: number } | null;
  suppliers?: { id: string; name: string } | null;
  profiles?: { id: string; full_name: string; email: string } | null;
};

export async function listStockMovements(options?: {
  q?: string;
  supplierId?: string;
  type?: string;
  limit?: number;
}): Promise<StockMovementRow[]> {
  if (!isSupabaseConfigured()) return [];
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();

  let query = supabase
    .from("stock_movements")
    .select(
      "*, products(id, name, stock_qty), suppliers(id, name), profiles!stock_movements_created_by_fkey(id, full_name, email)",
    )
    .order("moved_at", { ascending: false })
    .limit(options?.limit ?? 100);

  if (options?.supplierId) query = query.eq("supplier_id", options.supplierId);
  if (options?.type) query = query.eq("movement_type", options.type);
  if (options?.q?.trim()) {
    const q = options.q.trim().replace(/[%_,]/g, " ").slice(0, 100);
    if (q) query = query.ilike("product_name_snapshot", `%${q}%`);
  }

  const { data, error } = await query;
  if (error) {
    // FK adı farklıysa kullanıcı bilgisiz listele
    let fallback = supabase
      .from("stock_movements")
      .select("*, products(id, name, stock_qty), suppliers(id, name)")
      .order("moved_at", { ascending: false })
      .limit(options?.limit ?? 100);
    if (options?.supplierId) fallback = fallback.eq("supplier_id", options.supplierId);
    if (options?.type) fallback = fallback.eq("movement_type", options.type);
    if (options?.q?.trim()) {
      const q = options.q.trim().replace(/[%_,]/g, " ").slice(0, 100);
      if (q) fallback = fallback.ilike("product_name_snapshot", `%${q}%`);
    }
    const { data: data2 } = await fallback;
    return (data2 as StockMovementRow[]) ?? [];
  }
  return data as StockMovementRow[];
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
