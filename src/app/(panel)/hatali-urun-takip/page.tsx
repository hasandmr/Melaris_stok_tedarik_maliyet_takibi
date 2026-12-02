import { listFaultyProductTracking } from "@/lib/faulty-products";
import { FaultyProductTrackingView } from "@/components/faulty-products/faulty-product-tracking-view";

export default async function HataliUrunTakipPage() {
  const { rows, tableMissing, error } = await listFaultyProductTracking(3000);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Hatalı Ürün Takip
        </h1>
        <p className="text-sm text-muted-foreground">
          Yanlış / hasarlı giden ürünler · kırmızı satır = operasyon tamam · üstü
          çizili metin
        </p>
      </div>
      <FaultyProductTrackingView
        rows={rows}
        tableMissing={tableMissing}
        loadError={error}
      />
    </div>
  );
}
