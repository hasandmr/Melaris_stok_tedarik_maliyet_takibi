import { listActivePurchaseMovements } from "@/lib/stock-queries";
import { listProducts } from "@/lib/products";
import { OrdersEditView } from "@/components/orders/orders-edit-view";

export default async function SiparisDuzenlePage() {
  const [movements, products] = await Promise.all([
    listActivePurchaseMovements(200),
    listProducts({ activeOnly: true }),
  ]);

  return <OrdersEditView movements={movements} products={products} />;
}
