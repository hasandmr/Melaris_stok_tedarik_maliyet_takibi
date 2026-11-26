import Link from "next/link";
import { listSuppliers } from "@/lib/suppliers";
import { SupplierPicker } from "@/components/catalog/supplier-picker";

export default async function SatinAlmaPage() {
  // Sadece isimler — ürün sayısı listede yok (ağır sayım yok, sayfa hızlı kalır)
  const suppliers = await listSuppliers({ includeInactive: false });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Satın Alma</h1>
        <p className="text-sm text-muted-foreground">
          Sipariş vermek istediğiniz tedarikçiyi seçin
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <p>{suppliers.length} tedarikçi · sepete ekleyip sipariş verin</p>
        <Link
          href="/siparislerim"
          className="text-[var(--melaris-brand-dark)] underline-offset-4 hover:underline"
        >
          Satın alma kayıtları →
        </Link>
      </div>

      <SupplierPicker
        suppliers={suppliers.map((s) => ({
          id: s.id,
          name: s.name,
          is_active: s.is_active,
        }))}
        hrefFor={(id) => `/satin-alma/${id}`}
        emptyHint="Aktif tedarikçi yok. Ürün Kataloğu’ndan tedarikçi ekleyin."
      />
    </div>
  );
}
