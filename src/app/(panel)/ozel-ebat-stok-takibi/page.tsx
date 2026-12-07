import { listStockTracking } from "@/lib/stock-tracking";
import { isCustomSizeRow } from "@/lib/custom-size-stock";
import { listSuppliers } from "@/lib/suppliers";
import { retagMisplacedCustomSizeStockAction } from "@/app/actions/stock-tracking";
import { CustomSizeStockView } from "@/components/stock-tracking/custom-size-stock-view";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export default async function OzelEbatStokTakibiPage() {
  // Stok Takibi’nde kalan katalog dışı kalemleri Özel Ebat’a taşı
  let retaggedCount = 0;
  try {
    const retag = await retagMisplacedCustomSizeStockAction();
    retaggedCount = retag.retagged ?? 0;
  } catch {
    /* sayfa yine yüklensin */
  }

  const [stock, suppliers] = await Promise.all([
    listStockTracking(10000),
    listSuppliers({ includeInactive: false }),
  ]);

  const customRows = stock.rows.filter((r) => isCustomSizeRow(r));
  const supplierNames = suppliers.map((s) => s.name);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Özel ebat stok takibi
        </h1>
        <p className="text-sm text-muted-foreground">
          Katalog dışı özel ölçüler · tedarikçi seçimi ve filtre · ürün adı,
          ebat, adet, açıklama · kayıtlar bu sayfada kalır
        </p>
      </div>

      {stock.tableMissing ? (
        <Alert variant="destructive">
          <AlertTitle>Stok takip tablosu henüz kurulmadı</AlertTitle>
          <AlertDescription>
            Önce Stok Takibi sayfasındaki kurulum SQL’ini çalıştırın, sonra bu
            sayfayı yenileyin.
          </AlertDescription>
        </Alert>
      ) : stock.error ? (
        <Alert variant="destructive">
          <AlertTitle>Kayıtlar yüklenemedi</AlertTitle>
          <AlertDescription>{stock.error}</AlertDescription>
        </Alert>
      ) : (
        <CustomSizeStockView
          rows={customRows}
          suppliers={supplierNames}
          retaggedCount={retaggedCount}
        />
      )}
    </div>
  );
}
