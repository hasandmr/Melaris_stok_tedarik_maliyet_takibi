import { redirect } from "next/navigation";
import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { listActivePurchaseMovements } from "@/lib/stock-queries";
import { listProducts } from "@/lib/products";
import { OrdersEditView } from "@/components/orders/orders-edit-view";

export default async function SiparisDuzenlePage() {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile)) redirect("/siparislerim");

  const [movements, products] = await Promise.all([
    listActivePurchaseMovements(200),
    listProducts({ activeOnly: true }),
  ]);

  return <OrdersEditView movements={movements} products={products} />;
}
