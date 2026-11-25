import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { listProducts } from "@/lib/products";
import { listAllSuppliers } from "@/lib/suppliers";
import { ProductsManager } from "@/components/products/products-manager";
import { LinkButton } from "@/components/ui/link-button";

export default async function KatalogSupplierPage({
  params,
  searchParams,
}: {
  params: Promise<{ supplierId: string }>;
  searchParams: Promise<{ q?: string }>;
}) {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile)) redirect("/dashboard");

  const { supplierId } = await params;
  const sp = await searchParams;
  const q = sp.q ?? "";
  const [products, suppliers] = await Promise.all([
    listProducts({ supplierId, q: q || undefined }),
    listAllSuppliers(),
  ]);
  const supplier = suppliers.find((s) => s.id === supplierId);
  if (!supplier) notFound();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/katalog"
            className="text-sm text-[var(--melaris-brand-dark)] underline-offset-4 hover:underline"
          >
            ← Tedarikçiler
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            Ürün Kataloğu
          </h1>
          <p className="text-sm text-muted-foreground">
            {supplier.name} · {products.length} ürün · ekleme, fiyat, kalite
            güncelleme
          </p>
        </div>
        <LinkButton href={`/satin-alma/${supplierId}`} variant="outline" size="sm">
          Bu tedarikçiden satın al
        </LinkButton>
      </div>

      <Suspense
        fallback={<p className="text-sm text-muted-foreground">Yükleniyor…</p>}
      >
        <ProductsManager
          products={products}
          suppliers={suppliers}
          isAdminUser={isAdmin(profile)}
          initialQuery={q}
          initialSupplierId={supplierId}
          lockSupplier
          manageTitle={`${supplier.name} ürünleri`}
        />
      </Suspense>
    </div>
  );
}
