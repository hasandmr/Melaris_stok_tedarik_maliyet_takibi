import { unstable_cache } from "next/cache";
import { getServiceRoleKey, getSupabaseEnv, isSupabaseConfigured } from "@/lib/env";

/** Önbellekli okumalar için service-role (yalnızca sunucu, kısa TTL). */
async function admin() {
  const { createClient } = await import("@supabase/supabase-js");
  const { url } = getSupabaseEnv();
  return createClient(url, getServiceRoleKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function safeAdmin() {
  try {
    if (!isSupabaseConfigured()) return null;
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
    return await admin();
  } catch {
    return null;
  }
}

async function fetchAllPages<T>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>,
  pageSize = 1000,
  max = 10000,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; from < max; from += pageSize) {
    const to = Math.min(from + pageSize - 1, max - 1);
    const { data, error } = await build(from, to);
    if (error) throw error;
    const chunk = data ?? [];
    rows.push(...chunk);
    if (chunk.length < pageSize) break;
  }
  return rows;
}

const PRODUCT_COLS =
  "id, name, supplier_id, purchase_price, unit_price_per_m2, area_m2, quality_name, size_label, stock_qty, is_active, created_by, created_at, updated_at, suppliers(id, name)";

export const getCachedActiveProducts = unstable_cache(
  async () => {
    try {
      const supabase = await safeAdmin();
      if (!supabase) return [];
      return await fetchAllPages(async (from, to) =>
        supabase
          .from("products")
          .select(PRODUCT_COLS)
          .eq("is_active", true)
          .order("name")
          .range(from, to),
      );
    } catch {
      return [];
    }
  },
  ["melaris-active-products-v1"],
  { revalidate: 120, tags: ["products"] },
);

export const getCachedProductsBySupplier = unstable_cache(
  async (supplierId: string) => {
    try {
      if (!supplierId) return [];
      const supabase = await safeAdmin();
      if (!supabase) return [];
      return await fetchAllPages(async (from, to) =>
        supabase
          .from("products")
          .select(PRODUCT_COLS)
          .eq("is_active", true)
          .eq("supplier_id", supplierId)
          .order("name")
          .range(from, to),
      );
    } catch {
      return [];
    }
  },
  ["melaris-products-by-supplier-v1"],
  { revalidate: 120, tags: ["products"] },
);

export const getCachedSuppliers = unstable_cache(
  async (includeInactive: boolean) => {
    try {
      const supabase = await safeAdmin();
      if (!supabase) return [];
      let q = supabase
        .from("suppliers")
        .select("id, name, notes, is_active, created_by, created_at, updated_at")
        .order("name");
      if (!includeInactive) q = q.eq("is_active", true);
      const { data, error } = await q;
      if (error || !data) return [];
      return data;
    } catch {
      return [];
    }
  },
  ["melaris-suppliers-v1"],
  { revalidate: 120, tags: ["suppliers"] },
);

const STOCK_TRACK_COLS =
  "id, product_name, size_label, quantity, supplier_name, quality_name, note, sort_order, created_at, updated_at";

export const getCachedStockTracking = unstable_cache(
  async () => {
    const supabase = await safeAdmin();
    if (!supabase) return [];
    try {
      return await fetchAllPages(async (from, to) =>
        supabase
          .from("stock_tracking")
          .select(STOCK_TRACK_COLS)
          .order("sort_order", { ascending: true })
          .order("product_name", { ascending: true })
          .order("size_label", { ascending: true })
          .range(from, to),
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (/quality_name/i.test(msg)) {
        try {
          return await fetchAllPages(async (from, to) =>
            supabase
              .from("stock_tracking")
              .select(
                "id, product_name, size_label, quantity, supplier_name, note, sort_order, created_at, updated_at",
              )
              .order("sort_order", { ascending: true })
              .order("product_name", { ascending: true })
              .order("size_label", { ascending: true })
              .range(from, to),
          );
        } catch {
          return [];
        }
      }
      return [];
    }
  },
  ["melaris-stock-tracking-v1"],
  { revalidate: 60, tags: ["stock-tracking"] },
);

export const getCachedSupplierProductCounts = unstable_cache(
  async () => {
    try {
      const supabase = await safeAdmin();
      if (!supabase) return [];
      const [{ data: suppliers }, productRows] = await Promise.all([
        supabase.from("suppliers").select("id, name, is_active").order("name"),
        fetchAllPages<{ supplier_id: string }>(async (from, to) =>
          supabase
            .from("products")
            .select("supplier_id")
            .eq("is_active", true)
            .range(from, to),
        ),
      ]);
      const counts = new Map<string, number>();
      for (const p of productRows) {
        counts.set(p.supplier_id, (counts.get(p.supplier_id) ?? 0) + 1);
      }
      return (suppliers ?? []).map((s) => ({
        id: s.id as string,
        name: s.name as string,
        is_active: Boolean(s.is_active),
        count: counts.get(s.id as string) ?? 0,
      }));
    } catch {
      return [];
    }
  },
  ["melaris-supplier-counts-v2"],
  { revalidate: 120, tags: ["products", "suppliers"] },
);

/** Panel stok maliyeti — yalnızca qty × alış fiyatı kolonları. */
export const getCachedStockCost = unstable_cache(
  async () => {
    try {
      const supabase = await safeAdmin();
      if (!supabase) return 0;
      const rows = await fetchAllPages<{
        stock_qty: number | null;
        purchase_price: number | null;
      }>(async (from, to) =>
        supabase
          .from("products")
          .select("stock_qty, purchase_price")
          .eq("is_active", true)
          .range(from, to),
      );
      let total = 0;
      for (const p of rows) {
        total += (Number(p.stock_qty) || 0) * (Number(p.purchase_price) || 0);
      }
      return total;
    } catch {
      return 0;
    }
  },
  ["melaris-stock-cost-v1"],
  { revalidate: 60, tags: ["products"] },
);
