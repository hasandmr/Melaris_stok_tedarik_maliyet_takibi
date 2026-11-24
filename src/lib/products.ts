import { isSupabaseConfigured } from "@/lib/env";
import type { Product } from "@/types/database";

export type ProductWithSupplier = Product & {
  suppliers?: { id: string; name: string } | null;
};

export async function listProducts(options?: {
  q?: string;
  supplierId?: string;
  activeOnly?: boolean;
}): Promise<ProductWithSupplier[]> {
  if (!isSupabaseConfigured()) return [];

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  let query = supabase
    .from("products")
    .select("*, suppliers(id, name)")
    .order("name");

  if (options?.activeOnly) {
    query = query.eq("is_active", true);
  }
  if (options?.supplierId) {
    query = query.eq("supplier_id", options.supplierId);
  }
  if (options?.q?.trim()) {
    const q = options.q.trim().replace(/[%_,]/g, " ").slice(0, 100);
    if (q) {
      query = query.or(
        `name.ilike.%${q}%,quality_name.ilike.%${q}%,size_label.ilike.%${q}%`,
      );
    }
  }

  const { data, error } = await query;
  if (error || !data) return [];
  return data as ProductWithSupplier[];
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
