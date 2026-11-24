import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { listAllSuppliers } from "@/lib/suppliers";
import { SuppliersManager } from "@/components/suppliers/suppliers-manager";

export default async function TedarikcilerPage() {
  const profile = await getCurrentProfile();
  const suppliers = await listAllSuppliers();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Tedarikçiler</h1>
        <p className="text-sm text-muted-foreground">
          Ekleme, düzenleme ve pasife alma
          {!isAdmin(profile) ? " (yalnızca görüntüleme)" : ""}.
        </p>
      </div>
      <SuppliersManager
        suppliers={suppliers}
        isAdminUser={isAdmin(profile)}
      />
    </div>
  );
}
