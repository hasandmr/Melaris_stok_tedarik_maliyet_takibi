import { StockDownloadPanel } from "@/components/catalog/stock-download-panel";
import { listProducts } from "@/lib/products";
import { listAllSuppliers } from "@/lib/suppliers";

export default async function StokIndirmePage({
  searchParams,
}: {
  searchParams: Promise<{ supplier?: string }>;
}) {
  const params = await searchParams;
  const supplierId = params.supplier ?? "";
  const [products, suppliers] = await Promise.all([
    listProducts({
      activeOnly: true,
      supplierId: supplierId || undefined,
    }),
    listAllSuppliers(),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Stok İndirme</h1>
        <p className="text-sm text-muted-foreground">
          Aktif ürün kataloğunu Excel olarak indirin
        </p>
      </div>
      <StockDownloadPanel
        products={products}
        suppliers={suppliers}
        initialSupplierId={supplierId}
      />
    </div>
  );
}
