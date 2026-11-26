import { getCurrentProfile, isAdmin } from "@/lib/auth";
import {
  maybeEnsureStockTrackingCoversProducts,
  listStockTracking,
} from "@/lib/stock-tracking";
import { listSuppliers } from "@/lib/suppliers";
import { StockTrackingView } from "@/components/stock-tracking/stock-tracking-view";

export default async function StokTakibiPage() {
  // Eksik kalem varsa 0 adetle ekle; zaten doluysa atla (her ± sonrası E80 riski)
  let ensure: {
    added: number;
    tableMissing: boolean;
    error?: string;
  } = { added: 0, tableMissing: false };
  try {
    ensure = await maybeEnsureStockTrackingCoversProducts();
  } catch {
    ensure = { added: 0, tableMissing: false };
  }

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
