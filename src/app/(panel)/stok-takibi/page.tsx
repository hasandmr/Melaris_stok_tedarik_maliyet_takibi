import { getCurrentProfile, isAdmin } from "@/lib/auth";
import {
  maybeEnsureStockTrackingCoversProducts,
  listStockTracking,
  zeroAllStockTrackingQuantitiesOnce,
} from "@/lib/stock-tracking";
import { isCustomSizeRow } from "@/lib/custom-size-stock";
import { listSuppliers } from "@/lib/suppliers";
import { StockTrackingView } from "@/components/stock-tracking/stock-tracking-view";
import { CustomSizeStockView } from "@/components/stock-tracking/custom-size-stock-view";

export default async function StokTakibiPage() {
  const profile = await getCurrentProfile();

  // Örnek 2’şer adetleri bir kez 0’a çek (sonraki ziyaretlerde korunur)
  try {
    await zeroAllStockTrackingQuantitiesOnce(profile?.id);
  } catch {
    /* sayfa yine yüklensin */
  }

  // Eksik kalem varsa 0 adetle ekle; zaten doluysa atla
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

  const [stock, suppliers] = await Promise.all([
    listStockTracking(10000),
    listSuppliers({ includeInactive: false }),
  ]);

  const catalogRows = stock.rows.filter((r) => !isCustomSizeRow(r));
  const customRows = stock.rows.filter((r) => isCustomSizeRow(r));
  const supplierNames = suppliers.map((s) => s.name);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Stok Takibi</h1>
        <p className="text-sm text-muted-foreground">
          Depo satış stoku · adet 0 olsa da tüm ürünler · tedarikçi / kalite
          filtre · esnek arama
        </p>
      </div>
      <StockTrackingView
        rows={catalogRows}
        suppliers={supplierNames}
        isAdminUser={isAdmin(profile)}
        tableMissing={stock.tableMissing || ensure.tableMissing}
        loadError={stock.error ?? ensure.error}
      />

      {!stock.tableMissing && !ensure.tableMissing && !stock.error && (
        <CustomSizeStockView rows={customRows} suppliers={supplierNames} />
      )}
    </div>
  );
}
