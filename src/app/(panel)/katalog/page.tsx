import { redirect } from "next/navigation";
import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { getSupplierProductCounts } from "@/lib/panel-stats";
import { KatalogSupplierHub } from "@/components/catalog/katalog-supplier-hub";

export default async function KatalogPage() {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile)) redirect("/dashboard");

  const suppliers = await getSupplierProductCounts();

  return <KatalogSupplierHub suppliers={suppliers} isAdminUser />;
}
