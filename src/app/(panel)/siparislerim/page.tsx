import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { listActivePurchaseMovements } from "@/lib/stock-queries";
import { LinkButton } from "@/components/ui/link-button";
import { OrdersByDay } from "@/components/orders/orders-by-day";

export default async function SiparislerimPage() {
  const [profile, movements] = await Promise.all([
    getCurrentProfile(),
    listActivePurchaseMovements(200),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Siparişlerim</h1>
          <p className="text-sm text-muted-foreground">
            Günlük depo girişleri · ad soyad (kim adına) · güne tıklayınca detay
          </p>
        </div>
        {isAdmin(profile) && (
          <LinkButton href="/siparislerim/duzenle">Kayıt Düzelt</LinkButton>
        )}
      </div>

      <OrdersByDay movements={movements} />
    </div>
  );
}
