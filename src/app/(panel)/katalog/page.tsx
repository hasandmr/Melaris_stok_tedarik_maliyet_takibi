import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { getSupplierProductCounts } from "@/lib/panel-stats";
import { KatalogSupplierHub } from "@/components/catalog/katalog-supplier-hub";

export default async function KatalogPage() {
  const [profile, suppliers] = await Promise.all([
    getCurrentProfile(),
    getSupplierProductCounts(),
  ]);

  return (
    <KatalogSupplierHub
      suppliers={suppliers}
      isAdminUser={isAdmin(profile)}
    />
  );
}
