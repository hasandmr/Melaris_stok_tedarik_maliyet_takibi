import Link from "next/link";
import { logoutAction } from "@/app/actions/auth";
import { getCurrentProfile } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export default async function OnayBekleniyorPage() {
  const profile = await getCurrentProfile();

  const title =
    profile?.status === "rejected"
      ? "Başvurunuz reddedildi"
      : !profile?.is_active
        ? "Hesabınız pasif"
        : "Onay bekleniyor";

  const description =
    profile?.status === "rejected"
      ? "Yönetici başvurunuzu reddetti. Sorularınız için yöneticinizle iletişime geçin."
      : !profile?.is_active
        ? "Hesabınız pasife alındı. Panele erişim kapalı."
        : "Kaydınız alındı. Yönetici onayından sonra dashboard’a erişebilirsiniz.";

  return (
    <div className="space-y-6">
      <Alert>
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription>{description}</AlertDescription>
      </Alert>
      {profile && (
        <p className="text-sm text-muted-foreground">
          {profile.full_name} · {profile.email}
        </p>
      )}
      <div className="flex gap-2">
        <form action={logoutAction}>
          <Button type="submit" variant="outline">
            Çıkış yap
          </Button>
        </form>
        <Link
          href="/giris"
          className="inline-flex h-8 items-center rounded-lg px-2.5 text-sm hover:bg-muted"
        >
          Giriş sayfası
        </Link>
      </div>
    </div>
  );
}
