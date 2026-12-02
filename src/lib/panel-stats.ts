import { formatInTimeZone } from "date-fns-tz";
import { isSupabaseConfigured } from "@/lib/env";
import { sumPaymentsBySupplier } from "@/lib/payments";
import { istanbulDayBounds, istanbulTodayIsoDate } from "@/lib/reports";

const TZ = "Europe/Istanbul";

function emptyStats() {
  return {
    openInCount: 0,
    monthPurchase: 0,
    monthQty: 0,
    totalInCount: 0,
    totalPurchases: 0,
    totalQty: 0,
    totalPaid: 0,
    totalRemaining: 0,
    paymentsTableMissing: false,
    recentIns: [] as Array<{
      id: string;
      name: string;
      movedAt: string;
      amount: number;
      qty: number;
      supplier: string;
    }>,
    trend: [] as Array<{ label: string; amount: number; qty: number }>,
    bySupplierDebt: [] as Array<{
      supplierId: string;
      name: string;
      purchased: number;
      purchasedQty: number;
      paid: number;
      /** Kalan borç = alış − ödeme (eksiye düşmez) */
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
    const { isAdmin, getCurrentProfile } = await import("@/lib/auth");
    const supabase = await createClient();
    const profile = await getCurrentProfile();
    const admin = isAdmin(profile);

    const today = istanbulTodayIsoDate();
    const monthStart = `${today.slice(0, 7)}-01`;
    const { startIso: monthStartIso } = istanbulDayBounds(monthStart);

    // Ödeme satırları RLS ile yalnızca admin; kullanıcıya boş özet
    const paymentsSum = admin
      ? await sumPaymentsBySupplier()
      : { bySupplier: new Map<string, number>(), total: 0, tableMissing: false };

    // Tüm alış (in) hareketlerini sayfalı çek — borç hesabı için
    type InRow = {
      id: string;
      product_name_snapshot: string;
      moved_at: string;
      total_amount: number;
      quantity: number;
      supplier_id: string;
      suppliers: { id?: string; name?: string } | { name?: string }[] | null;
    };
    const ins: InRow[] = [];
    const pageSize = 1000;
    for (let from = 0; from < 100_000; from += pageSize) {
      const { data, error } = await supabase
        .from("stock_movements")
        .select(
          "id, product_name_snapshot, moved_at, total_amount, quantity, supplier_id, suppliers(id, name)",
        )
        .eq("movement_type", "in")
        .order("moved_at", { ascending: false })
        .range(from, from + pageSize - 1);
      if (error || !data?.length) break;
      for (const m of data) {
        ins.push(m as unknown as InRow);
      }
      if (data.length < pageSize) break;
    }

    const monthIns = ins.filter(
      (m) => new Date(m.moved_at).toISOString() >= monthStartIso,
    );
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const openInCount = ins.filter(
      (m) => new Date(m.moved_at) >= weekAgo,
    ).length;

    let monthPurchase = 0;
    let monthQty = 0;
    for (const m of monthIns) {
      monthPurchase += Number(m.total_amount) || 0;
      monthQty += Number(m.quantity) || 0;
    }

    const purchaseMap = new Map<
      string,
      { name: string; purchased: number; purchasedQty: number }
    >();
    let totalPurchases = 0;
    let totalQty = 0;
    for (const m of ins) {
      const sid = m.supplier_id;
      const name = supplierName(m.suppliers, "Tedarikçi");
      const cur = purchaseMap.get(sid) ?? {
        name,
        purchased: 0,
        purchasedQty: 0,
      };
      const amt = Number(m.total_amount) || 0;
      const qty = Number(m.quantity) || 0;
      cur.purchased += amt;
      cur.purchasedQty += qty;
      totalPurchases += amt;
      totalQty += qty;
      purchaseMap.set(sid, cur);
    }

    const paidMap = paymentsSum.bySupplier;
    const totalPaid = paymentsSum.total;

    const supplierIds = new Set([
      ...purchaseMap.keys(),
      ...paidMap.keys(),
    ]);
    const bySupplierDebt = [...supplierIds]
      .map((supplierId) => {
        const purchased = purchaseMap.get(supplierId)?.purchased ?? 0;
        const purchasedQty =
          purchaseMap.get(supplierId)?.purchasedQty ?? 0;
        const name =
          purchaseMap.get(supplierId)?.name ??
          "Tedarikçi";
        const paid = paidMap.get(supplierId) ?? 0;
        const remaining = Math.max(0, purchased - paid);
        return {
          supplierId,
          name,
          purchased,
          purchasedQty,
          paid,
          total: remaining,
        };
      })
      .sort((a, b) => b.total - a.total);

    // Ödeme var ama alış listesinde isim yoksa suppliers’tan doldur
    const missingNames = bySupplierDebt.filter(
      (s) => s.name === "Tedarikçi" && paidMap.has(s.supplierId),
    );
    if (missingNames.length) {
      const { data: suppliers } = await supabase
        .from("suppliers")
        .select("id, name")
        .in(
          "id",
          missingNames.map((s) => s.supplierId),
        );
      const nameById = new Map(
        (suppliers ?? []).map((s) => [s.id as string, s.name as string]),
      );
      for (const row of bySupplierDebt) {
        if (row.name === "Tedarikçi" && nameById.has(row.supplierId)) {
          row.name = nameById.get(row.supplierId)!;
        }
      }
    }

    const totalRemaining = bySupplierDebt.reduce((s, x) => s + x.total, 0);

    const recentIns = ins.slice(0, 6).map((m) => ({
      id: m.id,
      name: m.product_name_snapshot,
      movedAt: m.moved_at,
      amount: Number(m.total_amount) || 0,
      qty: Number(m.quantity) || 0,
      supplier: supplierName(m.suppliers, "—"),
    }));

    const trendMap = new Map<string, { amount: number; qty: number }>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const key = formatInTimeZone(d, TZ, "yyyy-MM");
      trendMap.set(key, { amount: 0, qty: 0 });
    }
    for (const m of ins) {
      const key = formatInTimeZone(new Date(m.moved_at), TZ, "yyyy-MM");
      const cur = trendMap.get(key);
      if (cur) {
        cur.amount += Number(m.total_amount) || 0;
        cur.qty += Number(m.quantity) || 0;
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
    const trendTr = [...trendMap.entries()].map(([ym, v]) => ({
      label: monthLabels[Number(ym.slice(5, 7)) - 1] ?? ym,
      amount: v.amount,
      qty: v.qty,
    }));

    return {
      openInCount,
      monthPurchase,
      monthQty,
      totalInCount: ins.length,
      totalPurchases,
      totalQty,
      totalPaid,
      totalRemaining,
      paymentsTableMissing: Boolean(paymentsSum.tableMissing),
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
