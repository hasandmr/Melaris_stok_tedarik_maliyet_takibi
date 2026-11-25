import Link from "next/link";
import { ChevronRight, Package, ShoppingCart } from "lucide-react";
import { getSupplierProductCounts } from "@/lib/panel-stats";
import { LinkButton } from "@/components/ui/link-button";

const TILE = [
  "bg-[#84903c]",
  "bg-[#6f7a32]",
  "bg-[#5c6452]",
  "bg-[#a3ad6e]",
  "bg-[#3a4130]",
  "bg-[#96a05a]",
];

export default async function SatinAlmaPage() {
  const suppliers = await getSupplierProductCounts();
  const active = suppliers.filter((s) => s.is_active);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Satın Alma</h1>
          <p className="text-sm text-muted-foreground">
            Sipariş vermek istediğiniz tedarikçiyi seçin
          </p>
        </div>
        <LinkButton href="/katalog">
          <ShoppingCart className="size-4" />
          Tüm katalog
        </LinkButton>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <p>
          {active.length} tedarikçi · katalogdan yüklü ürünler
        </p>
        <Link
          href="/siparislerim"
          className="text-[var(--melaris-brand-dark)] underline-offset-4 hover:underline"
        >
          Satın alma kayıtları →
        </Link>
      </div>

      <div className="grid gap-3">
        {active.map((s, i) => (
          <Link
            key={s.id}
            href={`/katalog?supplier=${s.id}`}
            className="group flex items-center gap-4 rounded-2xl border border-border bg-card p-4 shadow-sm transition hover:border-[var(--melaris-brand)]/50 hover:shadow-md"
          >
            <div
              className={`flex size-12 items-center justify-center rounded-xl text-white ${TILE[i % TILE.length]}`}
            >
              <Package className="size-6" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-lg font-semibold">{s.name}</p>
              <p className="text-sm text-muted-foreground">{s.count} ürün</p>
            </div>
            <ChevronRight className="size-5 text-muted-foreground group-hover:text-[var(--melaris-brand)]" />
          </Link>
        ))}
        {active.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            Aktif tedarikçi yok. Yönetim → Tedarikçiler veya Excel içe aktar.
          </p>
        )}
      </div>
    </div>
  );
}
