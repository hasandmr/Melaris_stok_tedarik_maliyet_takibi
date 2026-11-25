import { isSupabaseConfigured } from "@/lib/env";
import {
  getCachedActiveProducts,
  getCachedProductsBySupplier,
} from "@/lib/data-cache";
import type { Product } from "@/types/database";

export type ProductWithSupplier = Product & {
  suppliers?: { id: string; name: string } | null;
};

async function fetchProductsLive(options?: {
  supplierId?: string;
  activeOnly?: boolean;
}): Promise<ProductWithSupplier[]> {
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const pageSize = 1000;
  const rows: ProductWithSupplier[] = [];
  for (let from = 0; from < 10000; from += pageSize) {
    let query = supabase
      .from("products")
      .select(
        "id, name, supplier_id, purchase_price, unit_price_per_m2, area_m2, quality_name, size_label, stock_qty, is_active, created_by, created_at, updated_at, suppliers(id, name)",
      )
      .order("name")
      .range(from, from + pageSize - 1);
    if (options?.activeOnly) query = query.eq("is_active", true);
    if (options?.supplierId) query = query.eq("supplier_id", options.supplierId);
    const { data, error } = await query;
    if (error || !data?.length) break;
    rows.push(...(data as unknown as ProductWithSupplier[]));
    if (data.length < pageSize) break;
  }
  return rows;
}

export async function listProducts(options?: {
  q?: string;
  supplierId?: string;
  activeOnly?: boolean;
}): Promise<ProductWithSupplier[]> {
  if (!isSupabaseConfigured()) return [];

  if (options?.activeOnly) {
    try {
      const rows = options.supplierId
        ? await getCachedProductsBySupplier(options.supplierId)
        : await getCachedActiveProducts();
      if (rows.length > 0) return rows as unknown as ProductWithSupplier[];
    } catch {
      /* canlı yedek */
    }
    return fetchProductsLive({
      activeOnly: true,
      supplierId: options.supplierId,
    });
  }

  return fetchProductsLive({
    activeOnly: false,
    supplierId: options?.supplierId,
  });
}

export async function getProductCount(): Promise<number> {
  if (!isSupabaseConfigured()) return 0;
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { count } = await supabase
    .from("products")
    .select("id", { count: "exact", head: true });
  return count ?? 0;
}
