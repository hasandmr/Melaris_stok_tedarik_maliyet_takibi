import { notFound } from "next/navigation";
import { listProducts } from "@/lib/products";
import { listAllSuppliers } from "@/lib/suppliers";
import { CatalogView } from "@/components/catalog/catalog-view";

export default async function SatinAlmaSupplierPage({
  params,
}: {
  params: Promise<{ supplierId: string }>;
}) {
  const { supplierId } = await params;
  const [products, suppliers] = await Promise.all([
    listProducts({ activeOnly: true, supplierId }),
    listAllSuppliers(),
  ]);
  const supplier = suppliers.find((s) => s.id === supplierId);
  if (!supplier) notFound();

  return (
    <CatalogView
      mode="purchase"
      products={products}
      supplierName={supplier.name}
      supplierId={supplier.id}
      backHref="/satin-alma"
      backLabel="← Tedarikçiler"
    />
  );
}
