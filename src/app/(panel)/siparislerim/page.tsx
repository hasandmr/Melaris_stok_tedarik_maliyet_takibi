import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { listActivePurchaseMovements } from "@/lib/stock-queries";
import { LinkButton } from "@/components/ui/link-button";
import { OrdersByDay } from "@/components/orders/orders-by-day";

export default async function SiparislerimPage() {
  const profile = await getCurrentProfile();
  const admin = isAdmin(profile);
  // Excel / tarih filtresi için daha geniş pencere; istemci de filtreler
  const all = await listActivePurchaseMovements(3000, {
    userId: admin ? undefined : profile?.id,
  });
  const movements = admin
    ? all
    : all.filter((m) => m.created_by === profile?.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Siparişlerim</h1>
          <p className="text-sm text-muted-foreground">
            Günlük depo girişleri · tarih / tedarikçi filtre · Excel indir · gün
            veya seçili kalemlerin sipariş tarihini taşıyın
            {admin ? "" : " (kendi kayıtlarınız)"}
          </p>
        </div>
        {admin && (
          <LinkButton href="/siparislerim/duzenle">Kayıt Düzelt</LinkButton>
        )}
      </div>

      <OrdersByDay
        movements={movements}
        currentUserId={profile?.id ?? null}
        isAdminUser={admin}
      />
    </div>
  );
}
