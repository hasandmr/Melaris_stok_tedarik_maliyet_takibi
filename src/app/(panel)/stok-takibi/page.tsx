import { listStockTracking } from "@/lib/stock-tracking";
import { StockTrackingView } from "@/components/stock-tracking/stock-tracking-view";

export default async function StokTakibiPage() {
  const { rows, tableMissing, error } = await listStockTracking(5000);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Stok Takibi</h1>
        <p className="text-sm text-muted-foreground">
          Depodaki satış stoku · ürün adı / ebat / adet · seri ile filtrele
        </p>
      </div>
      <StockTrackingView
        rows={rows}
        tableMissing={tableMissing}
        loadError={error}
      />
    </div>
  );
}
