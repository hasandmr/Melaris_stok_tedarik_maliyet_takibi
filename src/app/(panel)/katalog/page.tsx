import { redirect } from "next/navigation";
import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { listSuppliers } from "@/lib/suppliers";
import { KatalogSupplierHub } from "@/components/catalog/katalog-supplier-hub";

export default async function KatalogPage() {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile)) redirect("/dashboard");

  // Liste sadece isim; ürün sayısı tedarikçi detayında (hafif sayfa)
  const suppliers = await listSuppliers({ includeInactive: true });

  return (
    <KatalogSupplierHub
      suppliers={suppliers.map((s) => ({
        id: s.id,
        name: s.name,
        is_active: s.is_active,
      }))}
      isAdminUser
    />
  );
}
