import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { listSuppliers, getSeedSupplierNames } from "@/lib/suppliers";

export default async function DashboardPage() {
  const profile = await getCurrentProfile();
  const suppliers = await listSuppliers();
  const admin = isAdmin(profile);
  const names =
    suppliers.length > 0
      ? suppliers.map((s) => s.name)
      : [...getSeedSupplierNames()];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Genel stok ve tedarik durumu
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Toplam ürün</CardDescription>
            <CardTitle className="text-3xl">0</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Aktarım Aşama 3’te onayla yapılacak (1.597 aday)
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Tedarikçi</CardDescription>
            <CardTitle className="text-3xl">{suppliers.length || names.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Puffony, Emka, Valery, Konfor, Caretta, Yasin Kaplan
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Toplam stok</CardDescription>
            <CardTitle className="text-3xl">0</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Stok hareketleri Aşama 4
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Stok maliyeti</CardDescription>
            <CardTitle className="text-3xl">₺0,00</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            purchase_price × stok (Total Fiyat)
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Tedarikçiler</CardTitle>
            <CardDescription>Kayıtlı / seed listesi</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {names.map((name) => (
              <Badge key={name} variant="secondary">
                {name}
              </Badge>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Oturum</CardTitle>
            <CardDescription>Yetki özeti</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              Rol:{" "}
              <span className="font-medium">
                {admin ? "Yönetici" : "Standart kullanıcı"}
              </span>
            </p>
            <p>
              Negatif stok:{" "}
              <span className="font-medium">çıkış tamamen engelli</span>
            </p>
            <p>Standart stok türleri: giriş, çıkış, iade</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
