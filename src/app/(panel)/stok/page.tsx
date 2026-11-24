import { Suspense } from "react";
import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { listProducts } from "@/lib/products";
import { listAllSuppliers } from "@/lib/suppliers";
import { listStockMovements } from "@/lib/stock-queries";
import { StockManager } from "@/components/stock/stock-manager";

export default async function StokPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; supplier?: string; type?: string }>;
}) {
  const params = await searchParams;
  const profile = await getCurrentProfile();
  const q = params.q ?? "";
  const supplierId = params.supplier ?? "";
  const type = params.type ?? "";

  const [products, suppliers, movements] = await Promise.all([
    listProducts({ activeOnly: true }),
    listAllSuppliers(),
    listStockMovements({
      q,
      supplierId: supplierId || undefined,
      type: type || undefined,
      limit: 150,
    }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Stok hareketleri</h1>
        <p className="text-sm text-muted-foreground">
          Negatif stok engelli · silme yerine ters kayıt
          {!isAdmin(profile)
            ? " · yetkiniz: giriş / çıkış / iade"
            : " · yönetici: tüm türler + ters kayıt"}
          .
        </p>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Yükleniyor…</p>}>
        <StockManager
          products={products}
          suppliers={suppliers}
          movements={movements}
          isAdminUser={isAdmin(profile)}
          initialQuery={q}
          initialSupplierId={supplierId}
          initialType={type}
        />
      </Suspense>
    </div>
  );
}
