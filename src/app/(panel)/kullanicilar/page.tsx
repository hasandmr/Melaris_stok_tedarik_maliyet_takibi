import { redirect } from "next/navigation";
import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export default async function KullanicilarPage() {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile)) redirect("/dashboard");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Kullanıcılar</h1>
        <p className="text-sm text-muted-foreground">
          Başvuru onay / red ve pasife alma.
        </p>
      </div>
      <Alert>
        <AlertTitle>Aşama 2 altyapısı hazır</AlertTitle>
        <AlertDescription>
          Profil durumu: pending → approved / rejected. Yönetim ekranı detayı
          sonraki iterasyonda genişletilecek; RLS politikaları migration’da
          tanımlı.
        </AlertDescription>
      </Alert>
    </div>
  );
}
