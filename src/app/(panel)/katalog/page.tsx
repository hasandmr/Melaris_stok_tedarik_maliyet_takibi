import { listProducts } from "@/lib/products";
import { listAllSuppliers } from "@/lib/suppliers";
import { CatalogView } from "@/components/catalog/catalog-view";

export default async function KatalogPage({
  searchParams,
}: {
  searchParams: Promise<{ supplier?: string; q?: string }>;
}) {
  const params = await searchParams;
  const supplierId = params.supplier ?? "";
  const [products, suppliers] = await Promise.all([
    listProducts({
      activeOnly: true,
      supplierId: supplierId || undefined,
      q: params.q,
    }),
    listAllSuppliers(),
  ]);
  const supplierName =
    suppliers.find((s) => s.id === supplierId)?.name ?? null;

  return (
    <CatalogView
      products={products}
      supplierName={supplierName}
      supplierId={supplierId || null}
    />
  );
}
