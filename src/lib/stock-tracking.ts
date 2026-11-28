import { isSupabaseConfigured } from "@/lib/env";
import type { StockTrackingItem } from "@/types/database";

export { seriesKey } from "@/lib/stock-tracking-utils";

export type StockTrackingListResult = {
  rows: StockTrackingItem[];
  tableMissing: boolean;
  error?: string;
};

function isMissingTable(error: { message?: string; code?: string }) {
  const msg = error.message ?? "";
  return (
    /relation .*stock_tracking.* does not exist/i.test(msg) ||
    /could not find the table/i.test(msg) ||
    error.code === "42P01" ||
    error.code === "PGRST205"
  );
}

function rowKey(name: string, size: string) {
  return `${name.trim().toLocaleLowerCase("tr-TR")}||${size.trim().toLocaleLowerCase("tr-TR")}`;
}

/**
 * Yalnızca katalogda daha fazla ürün varken senkron çalıştırır
 * (her sayfa yükünde / +/- sonrası ağır tarama → yayın E80 riski).
 */
export async function maybeEnsureStockTrackingCoversProducts(): Promise<{
  added: number;
  tableMissing: boolean;
  error?: string;
  skipped?: boolean;
}> {
  if (!isSupabaseConfigured()) {
    return { added: 0, tableMissing: false, skipped: true };
  }
  try {
    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    const [prod, stock] = await Promise.all([
      supabase
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("is_active", true),
      supabase
        .from("stock_tracking")
        .select("id", { count: "exact", head: true }),
    ]);
    if (stock.error) {
      return {
        added: 0,
        tableMissing: isMissingTable(stock.error),
        error: isMissingTable(stock.error) ? undefined : stock.error.message,
      };
    }
    const productCount = prod.count ?? 0;
    const stockCount = stock.count ?? 0;
    // Stok satırı katalog kadar veya daha fazlaysa dokunma
    if (stockCount >= productCount && stockCount > 0) {
      return { added: 0, tableMissing: false, skipped: true };
    }
    return await ensureStockTrackingCoversProducts();
  } catch (e) {
    return {
      added: 0,
      tableMissing: false,
      error: e instanceof Error ? e.message : "Senkron atlandı",
    };
  }
}

/**
 * Katalogdaki aktif ürünleri stok takibine 0 adetle ekler (yoksa).
 * Böylece adet 0 olsa da tüm kalemler listede kalır.
 */
export async function ensureStockTrackingCoversProducts(): Promise<{
  added: number;
  tableMissing: boolean;
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { added: 0, tableMissing: false };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const pageSize = 1000;

  const existing = new Set<string>();
  for (let from = 0; from < 50000; from += pageSize) {
    const { data, error } = await supabase
      .from("stock_tracking")
      .select("product_name, size_label")
      .range(from, from + pageSize - 1);
    if (error) {
      return {
        added: 0,
        tableMissing: isMissingTable(error),
        error: isMissingTable(error) ? undefined : error.message,
      };
    }
    const chunk = data ?? [];
    for (const r of chunk) {
      existing.add(
        rowKey(String(r.product_name ?? ""), String(r.size_label ?? "")),
      );
    }
    if (chunk.length < pageSize) break;
  }

  type Prod = {
    name: string;
    size_label: string | null;
    quality_name: string | null;
    suppliers: { name?: string } | { name?: string }[] | null;
  };
  const missing: Array<{
    product_name: string;
    size_label: string;
    quantity: number;
    supplier_name: string | null;
    quality_name: string | null;
    sort_order: number;
  }> = [];

  for (let from = 0; from < 50000; from += pageSize) {
    const { data, error } = await supabase
      .from("products")
      .select("name, size_label, quality_name, suppliers(name)")
      .eq("is_active", true)
      .order("name")
      .range(from, from + pageSize - 1);
    if (error || !data?.length) break;
    for (const p of data as unknown as Prod[]) {
      const name = (p.name ?? "").trim();
      const size = (p.size_label ?? "—").trim() || "—";
      if (!name) continue;
      const k = rowKey(name, size);
      if (existing.has(k)) continue;
      existing.add(k);
      const rel = p.suppliers;
      const supplier = Array.isArray(rel)
        ? (rel[0]?.name ?? null)
        : (rel?.name ?? null);
      missing.push({
        product_name: name,
        size_label: size,
        quantity: 0,
        supplier_name: supplier,
        quality_name: p.quality_name?.trim() || null,
        sort_order: 0,
      });
    }
    if (data.length < pageSize) break;
  }

  if (missing.length === 0) return { added: 0, tableMissing: false };

  let added = 0;
  try {
    for (let i = 0; i < missing.length; i += 200) {
      const batch = missing.slice(i, i + 200);
      let { error } = await supabase.from("stock_tracking").insert(batch);
      if (error && /quality_name/i.test(error.message ?? "")) {
        const without = batch.map(({ quality_name: _q, ...rest }) => rest);
        ({ error } = await supabase.from("stock_tracking").insert(without));
      }
      if (error) {
        // unique çakışması olursa sayfayı yine de yükle
        if (!/unique|duplicate/i.test(error.message ?? "")) {
          return {
            added,
            tableMissing: false,
            error: error.message,
          };
        }
      } else {
        added += batch.length;
      }
    }
  } catch (e) {
    return {
      added,
      tableMissing: false,
      error: e instanceof Error ? e.message : "Senkron tamamlanamadı",
    };
  }

  return { added, tableMissing: false };
}

const ZERO_MARKER = "stock_tracking.zero_all_v1";

/**
 * Stok takibindeki tüm adetleri bir kez 0 yapar (eski 2’şer örnek dolum).
 * audit_logs işaretçisiyle tekrar çalışmaz — sonraki ziyaretlerde kullanıcı adetleri korunur.
 */
export async function zeroAllStockTrackingQuantitiesOnce(
  actorId?: string | null,
): Promise<{
  updated: boolean;
  skipped?: boolean;
  error?: string;
  tableMissing?: boolean;
}> {
  if (!isSupabaseConfigured()) return { updated: false };
  try {
    const { createClient } = await import("@/lib/supabase/server");
    const { createAdminClientSafe } = await import("@/lib/supabase/admin");
    const supabase = createAdminClientSafe() ?? (await createClient());

    const { data: marker } = await supabase
      .from("audit_logs")
      .select("id")
      .eq("action", ZERO_MARKER)
      .limit(1);
    if (marker && marker.length > 0) {
      return { updated: false, skipped: true };
    }

    const { error } = await supabase
      .from("stock_tracking")
      .update({ quantity: 0 })
      .gt("quantity", 0);
    if (error) {
      return {
        updated: false,
        tableMissing: isMissingTable(error),
        error: isMissingTable(error) ? undefined : error.message,
      };
    }

    await supabase.from("audit_logs").insert({
      actor_id: actorId ?? null,
      action: ZERO_MARKER,
      entity_type: "stock_tracking",
      entity_id: null,
      after_data: { quantity: 0 },
    });

    return { updated: true };
  } catch (e) {
    return {
      updated: false,
      error: e instanceof Error ? e.message : "Sıfırlama başarısız",
    };
  }
}

/** Supabase varsayılan 1000 satır sınırını aşmak için sayfalı çeker. */
export async function listStockTracking(
  limit = 10000,
): Promise<StockTrackingListResult> {
  if (!isSupabaseConfigured()) {
    return { rows: [], tableMissing: false };
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const pageSize = 1000;
  const rows: StockTrackingItem[] = [];

  for (let from = 0; from < limit; from += pageSize) {
    const to = Math.min(from + pageSize - 1, limit - 1);
    const { data, error } = await supabase
      .from("stock_tracking")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("product_name", { ascending: true })
      .order("size_label", { ascending: true })
      .range(from, to);

    if (error) {
      return {
        rows: [],
        tableMissing: isMissingTable(error),
        error: isMissingTable(error) ? undefined : error.message,
      };
    }
    const chunk = (data as StockTrackingItem[]) ?? [];
    rows.push(...chunk);
    if (chunk.length < pageSize) break;
  }

  return { rows, tableMissing: false };
}
