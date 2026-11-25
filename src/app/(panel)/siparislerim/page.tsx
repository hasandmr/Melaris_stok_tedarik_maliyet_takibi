import { listStockMovements } from "@/lib/stock-queries";
import { LinkButton } from "@/components/ui/link-button";
import { OrdersByDay } from "@/components/orders/orders-by-day";

export default async function SiparislerimPage() {
  const movements = await listStockMovements({
    type: "in",
    limit: 200,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Siparişlerim</h1>
          <p className="text-sm text-muted-foreground">
            Günlük depo girişleri · güne tıklayınca kalem detayı
          </p>
        </div>
        <LinkButton href="/satin-alma">Yeni Sipariş Ver</LinkButton>
      </div>

      <OrdersByDay movements={movements} />
    </div>
  );
}
