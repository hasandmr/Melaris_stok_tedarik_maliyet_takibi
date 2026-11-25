import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { getProductCount } from "@/lib/products";
import { listAllSuppliers } from "@/lib/suppliers";
import { getDashboardStockStats } from "@/lib/stock-queries";
import { formatMoneyTRY, formatNumberTR } from "@/lib/format";
import Link from "next/link";

export default async function DashboardPage() {
  const profile = await getCurrentProfile();
  const [suppliers, productCount, stockStats] = await Promise.all([
    listAllSuppliers(),
    getProductCount(),
    getDashboardStockStats(),
  ]);
  const admin = isAdmin(profile);
  const activeSuppliers = suppliers.filter((s) => s.is_active);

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
            <CardTitle className="text-3xl">{productCount}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {productCount === 0
              ? "Excel aktarımı: menü → Excel içe aktar"
              : "Ürünler sayfasından yönetin"}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Aktif tedarikçi</CardDescription>
            <CardTitle className="text-3xl">{activeSuppliers.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Toplam kayıt: {suppliers.length}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Toplam stok</CardDescription>
            <CardTitle className="text-3xl">
              {formatNumberTR(stockStats.totalQty, 3)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Aktif ürünlerin stok adedi
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Stok maliyeti</CardDescription>
            <CardTitle className="text-3xl">
              {formatMoneyTRY(stockStats.totalCost)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Total Fiyat × stok
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Tedarikçiler</CardTitle>
            <CardDescription>
              <Link href="/tedarikciler" className="underline-offset-4 hover:underline">
                Tümünü yönet
              </Link>
              {" · "}
              <Link href="/raporlar?preset=month" className="underline-offset-4 hover:underline">
                Aylık rapor
              </Link>
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {suppliers.map((s) => (
              <Link key={s.id} href={`/raporlar?preset=month&supplier=${s.id}`}>
                <Badge variant={s.is_active ? "secondary" : "outline"}>
                  {s.name}
                </Badge>
              </Link>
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
            {admin && (
              <p>
                Excel aktarım:{" "}
                <Link href="/ice-aktar" className="underline-offset-4 hover:underline">
                  /ice-aktar
                </Link>
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
