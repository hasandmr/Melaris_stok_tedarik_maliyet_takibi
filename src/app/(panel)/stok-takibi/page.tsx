import { getCurrentProfile, isAdmin } from "@/lib/auth";
import {
  ensureStockTrackingCoversProducts,
  listStockTracking,
} from "@/lib/stock-tracking";
import { listSuppliers } from "@/lib/suppliers";
import { StockTrackingView } from "@/components/stock-tracking/stock-tracking-view";

export default async function StokTakibiPage() {
  // Katalogda olup stok takibinde olmayan kalemleri 0 adetle ekle
  const ensure = await ensureStockTrackingCoversProducts();

  const [profile, stock, suppliers] = await Promise.all([
    getCurrentProfile(),
    listStockTracking(10000),
    listSuppliers({ includeInactive: false }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Stok Takibi</h1>
        <p className="text-sm text-muted-foreground">
          Depo satış stoku · adet 0 olsa da tüm ürünler · tedarikçi / kalite
          filtre · esnek arama
        </p>
      </div>
      <StockTrackingView
        rows={stock.rows}
        suppliers={suppliers.map((s) => s.name)}
        isAdminUser={isAdmin(profile)}
        tableMissing={stock.tableMissing || ensure.tableMissing}
        loadError={stock.error ?? ensure.error}
      />
    </div>
  );
}
