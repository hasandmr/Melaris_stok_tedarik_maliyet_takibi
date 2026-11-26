import { Suspense } from "react";
import { listAllSuppliers } from "@/lib/suppliers";
import { listStockMovements } from "@/lib/stock-queries";
import { listProfiles } from "@/lib/users";
import {
  resolvePresetRange,
  rowInDateRange,
  toReportRows,
  type ReportPreset,
} from "@/lib/reports";
import { matchesFlexibleSearch } from "@/lib/search";
import { ReportsView } from "@/components/reports/reports-view";

export default async function RaporlarPage({
  searchParams,
}: {
  searchParams: Promise<{
    preset?: string;
    from?: string;
    to?: string;
    supplier?: string;
    q?: string;
    type?: string;
    user?: string;
    view?: string;
  }>;
}) {
  const params = await searchParams;
  const preset = (
    ["today", "week", "month", "year", "custom"].includes(params.preset ?? "")
      ? params.preset
      : "month"
  ) as ReportPreset;
  const range = resolvePresetRange(preset, params.from, params.to);
  const view = params.view === "daily" ? "daily" : "monthly";
  const supplierId = params.supplier ?? "";
  const q = params.q ?? "";
  const type = params.type ?? "";
  const userId = params.user ?? "";

  const [suppliers, users, movements] = await Promise.all([
    listAllSuppliers(),
    listProfiles(),
    listStockMovements({
      supplierId: supplierId || undefined,
      // q istemci/esnek filtrede de uygulanır; SQL’de kaba ön filtre
      q: q || undefined,
      type: type || undefined,
      userId: userId || undefined,
      fromDate: range.from,
      toDate: range.to,
      limit: 2000,
    }),
  ]);

  // İstanbul gününe göre kesin kes (DB timezone kayması / geniş sorgu)
  let rows = toReportRows(movements).filter((r) =>
    rowInDateRange(r, range.from, range.to),
  );
  if (q.trim()) {
    rows = rows.filter((r) =>
      matchesFlexibleSearch(q, r.productName, r.supplierName, r.note, r.userName),
    );
  }
  const approvedUsers = users
    .filter((u) => u.status === "approved")
    .map((u) => ({ id: u.id, full_name: u.full_name, email: u.email }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Raporlar</h1>
        <p className="text-sm text-muted-foreground">
          Tedarikçi / ürün / tarih filtreli günlük ve aylık stok özeti · Excel ve
          PDF. Cari/fatura modülü yok.
        </p>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Yükleniyor…</p>}>
        <ReportsView
          rows={rows}
          suppliers={suppliers}
          users={approvedUsers}
          filters={{
            preset,
            from: range.from,
            to: range.to,
            supplierId,
            q,
            type,
            userId,
            view,
          }}
        />
      </Suspense>
    </div>
  );
}
