import { redirect } from "next/navigation";
import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { BulkOrderForm } from "@/components/catalog/bulk-order-form";
import { listProducts } from "@/lib/products";
import { LinkButton } from "@/components/ui/link-button";

export default async function TopluSiparisPage() {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile)) redirect("/dashboard");

  const products = await listProducts({ activeOnly: true });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Toplu Sipariş Ekle
          </h1>
          <p className="text-sm text-muted-foreground">
            Stok kodu ve adet listesini yapıştırın; sepete eklenir
          </p>
        </div>
        <LinkButton href="/katalog" variant="outline">
          Kataloğa Git
        </LinkButton>
      </div>
      <BulkOrderForm products={products} />
    </div>
  );
}
