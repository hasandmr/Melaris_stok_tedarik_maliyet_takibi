import { getCurrentProfile } from "@/lib/auth";
import { LinkButton } from "@/components/ui/link-button";

/**
 * Geçici sade panel — E80 teşhisi için ağır sorgular yok.
 * Giriş sonrası en azından burası açılmalı.
 */
export default async function DashboardPage() {
  let name = "—";
  try {
    const profile = await getCurrentProfile();
    name = profile?.full_name ?? "—";
  } catch {
    /* layout zaten korur */
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
          Hoş Geldiniz, {name}
        </h1>
        <p className="text-sm text-muted-foreground">
          Melaris Halı tedarik paneli
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <LinkButton href="/satin-alma">Satın Alma</LinkButton>
        <LinkButton href="/siparislerim" variant="outline">
          Siparişlerim
        </LinkButton>
        <LinkButton href="/stok-takibi" variant="outline">
          Stok Takibi
        </LinkButton>
      </div>
      <p className="text-sm text-muted-foreground">
        Panel özeti geçici olarak sadeleştirildi; giriş sorunu giderildikten sonra
        istatistikler geri gelecek.
      </p>
    </div>
  );
}
