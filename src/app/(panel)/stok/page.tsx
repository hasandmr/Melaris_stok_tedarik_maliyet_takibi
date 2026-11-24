import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export default function StokPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Stok hareketleri</h1>
        <p className="text-sm text-muted-foreground">
          Negatif stok çıkışı engelli · silme yerine ters kayıt.
        </p>
      </div>
      <Alert>
        <AlertTitle>Aşama 4</AlertTitle>
        <AlertDescription>
          Standart kullanıcı: giriş, çıkış, iade. Yönetici: hasarlı, düzeltme,
          ters kayıt.
        </AlertDescription>
      </Alert>
    </div>
  );
}
