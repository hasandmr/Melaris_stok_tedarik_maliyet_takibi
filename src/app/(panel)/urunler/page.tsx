import { Suspense } from "react";
import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { listProducts } from "@/lib/products";
import { listAllSuppliers } from "@/lib/suppliers";
import { ProductsManager } from "@/components/products/products-manager";

export default async function UrunlerPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; supplier?: string }>;
}) {
  const params = await searchParams;
  const profile = await getCurrentProfile();
  const q = params.q ?? "";
  const supplierId = params.supplier ?? "";
  const [products, suppliers] = await Promise.all([
    listProducts({ q, supplierId: supplierId || undefined }),
    listAllSuppliers(),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Ürünler</h1>
        <p className="text-sm text-muted-foreground">
          Ürün adı = Stok Kodu (ölçü dahil). Alış = Total Fiyat.
        </p>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Yükleniyor…</p>}>
        <ProductsManager
          products={products}
          suppliers={suppliers}
          isAdminUser={isAdmin(profile)}
          initialQuery={q}
          initialSupplierId={supplierId}
        />
      </Suspense>
    </div>
  );
}
