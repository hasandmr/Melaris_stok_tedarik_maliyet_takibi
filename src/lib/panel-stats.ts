import { formatInTimeZone } from "date-fns-tz";
import { isSupabaseConfigured } from "@/lib/env";
import { istanbulDayBounds, istanbulTodayIsoDate } from "@/lib/reports";

const TZ = "Europe/Istanbul";

function emptyStats() {
  return {
    openInCount: 0,
    stockCost: 0,
    monthPurchase: 0,
    totalInCount: 0,
    recentIns: [] as Array<{
      id: string;
      name: string;
      movedAt: string;
      amount: number;
      qty: number;
      supplier: string;
    }>,
    trend: [] as Array<{ label: string; amount: number }>,
    bySupplierDebt: [] as Array<{
      supplierId: string;
      name: string;
      total: number;
    }>,
  };
}

function supplierName(
  rel: { name?: string } | { name?: string }[] | null | undefined,
  fallback: string,
) {
  if (Array.isArray(rel)) return rel[0]?.name ?? fallback;
  return rel?.name ?? fallback;
}

export async function getPanelDashboardStats() {
  if (!isSupabaseConfigured()) return emptyStats();

  try {
    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();

    const today = istanbulTodayIsoDate();
    const monthStart = `${today.slice(0, 7)}-01`;
    const { startIso: monthStartIso } = istanbulDayBounds(monthStart);

    const [{ data: products }, { data: movements }] = await Promise.all([
      supabase
        .from("products")
        .select("stock_qty, purchase_price")
        .eq("is_active", true)
        .limit(5000),
      supabase
        .from("stock_movements")
        .select(
          "id, product_name_snapshot, moved_at, total_amount, quantity, movement_type, supplier_id, suppliers(id, name)",
        )
        .eq("movement_type", "in")
        .order("moved_at", { ascending: false })
        .limit(400),
    ]);

    let stockCost = 0;
    for (const p of products ?? []) {
      stockCost +=
        (Number(p.stock_qty) || 0) * (Number(p.purchase_price) || 0);
    }

    const ins = movements ?? [];
    const monthIns = ins.filter(
      (m) => new Date(m.moved_at).toISOString() >= monthStartIso,
    );
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const openInCount = ins.filter(
      (m) => new Date(m.moved_at) >= weekAgo,
    ).length;

    let monthPurchase = 0;
    for (const m of monthIns) monthPurchase += Number(m.total_amount) || 0;

    const debtMap = new Map<string, { name: string; total: number }>();
    for (const m of ins) {
      const sid = m.supplier_id as string;
      const name = supplierName(
        m.suppliers as { name?: string } | { name?: string }[] | null,
        "Tedarikçi",
      );
      const cur = debtMap.get(sid) ?? { name, total: 0 };
      cur.total += Number(m.total_amount) || 0;
      debtMap.set(sid, cur);
    }
    const bySupplierDebt = [...debtMap.entries()]
      .map(([supplierId, v]) => ({
        supplierId,
        name: v.name,
        total: v.total,
      }))
      .sort((a, b) => b.total - a.total);

    const recentIns = ins.slice(0, 6).map((m) => ({
      id: m.id as string,
      name: m.product_name_snapshot as string,
      movedAt: m.moved_at as string,
      amount: Number(m.total_amount) || 0,
      qty: Number(m.quantity) || 0,
      supplier: supplierName(
        m.suppliers as { name?: string } | { name?: string }[] | null,
        "—",
      ),
    }));

    const trendMap = new Map<string, number>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const key = formatInTimeZone(d, TZ, "yyyy-MM");
      trendMap.set(key, 0);
    }
    for (const m of ins) {
      const key = formatInTimeZone(new Date(m.moved_at), TZ, "yyyy-MM");
      if (trendMap.has(key)) {
        trendMap.set(
          key,
          (trendMap.get(key) ?? 0) + (Number(m.total_amount) || 0),
        );
      }
    }

    const monthLabels = [
      "Oca",
      "Şub",
      "Mar",
      "Nis",
      "May",
      "Haz",
      "Tem",
      "Ağu",
      "Eyl",
      "Eki",
      "Kas",
      "Ara",
    ];
    const trendTr = [...trendMap.entries()].map(([ym, amount]) => ({
      label: monthLabels[Number(ym.slice(5, 7)) - 1] ?? ym,
      amount,
    }));

    return {
      openInCount,
      stockCost,
      monthPurchase,
      totalInCount: ins.length,
      recentIns,
      trend: trendTr,
      bySupplierDebt,
    };
  } catch {
    return emptyStats();
  }
}

export async function getSupplierProductCounts(): Promise<
  Array<{ id: string; name: string; count: number; is_active: boolean }>
> {
  if (!isSupabaseConfigured()) return [];
  try {
    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    const { data: suppliers } = await supabase
      .from("suppliers")
      .select("id, name, is_active")
      .order("name");

    // PostgREST ~1000 satır limiti — sayfalı çek, yoksa bazı tedarikçiler 0 görünür
    const counts = new Map<string, number>();
    const pageSize = 1000;
    for (let from = 0; from < 50000; from += pageSize) {
      const { data: products, error } = await supabase
        .from("products")
        .select("supplier_id")
        .eq("is_active", true)
        .range(from, from + pageSize - 1);
      if (error || !products?.length) break;
      for (const p of products) {
        const id = p.supplier_id as string;
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
      if (products.length < pageSize) break;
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
}
