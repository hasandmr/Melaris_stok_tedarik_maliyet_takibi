import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export default function RaporlarPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Raporlar</h1>
        <p className="text-sm text-muted-foreground">
          Günlük / aylık tedarikçi raporları — örnek cari ekstre düzeni.
        </p>
      </div>
      <Alert>
        <AlertTitle>Aşama 5</AlertTitle>
        <AlertDescription>
          Filtreler, accordion aylık görünüm, Excel/PDF dışa aktarım burada
          tamamlanacak. Cari/fatura modülü yok.
        </AlertDescription>
      </Alert>
    </div>
  );
}
