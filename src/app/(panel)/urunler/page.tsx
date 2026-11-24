import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export default function UrunlerPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Ürünler</h1>
        <p className="text-sm text-muted-foreground">
          Ürün adı = Stok Kodu (ölçü dahil, parçalanmaz).
        </p>
      </div>
      <Alert>
        <AlertTitle>Aşama 3</AlertTitle>
        <AlertDescription>
          1.597 ürün Excel’den önizleme + onay sonrası aktarılacak. Alış fiyatı =
          Total Fiyat; Birim Fiyat = ₺/m² bilgi alanı.
        </AlertDescription>
      </Alert>
    </div>
  );
}
