import { redirect } from "next/navigation";
import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { ProductImportPanel } from "@/components/import/product-import-panel";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export default async function IceAktarPage() {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile)) redirect("/dashboard");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Excel içe aktarma</h1>
        <p className="text-sm text-muted-foreground">
          Önce analiz ve önizleme, sonra açık onay ile aktarım.
        </p>
      </div>
      <Alert>
        <AlertTitle>Kurallar</AlertTitle>
        <AlertDescription>
          Stok kodu olduğu gibi korunur · Alış = Total Fiyat · Birim = ₺/m² bilgi ·
          Başlangıç stok 0 · Onaysız toplu aktarım yok.
        </AlertDescription>
      </Alert>
      <ProductImportPanel />
    </div>
  );
}
