import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { isDemoMode } from "@/lib/env";
import { getDemoSuppliers } from "@/lib/demo/store";
import { Badge } from "@/components/ui/badge";

export default async function DashboardPage() {
  const profile = await getCurrentProfile();
  const demo = isDemoMode();
  const suppliers = demo ? getDemoSuppliers() : [];
  const admin = isAdmin(profile);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Genel stok ve tedarik durumu
          {demo ? " (örnek veri — Supabase bağlanınca canlı istatistikler)" : ""}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Toplam ürün</CardDescription>
            <CardTitle className="text-3xl">{demo ? "0" : "—"}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Aktarım Aşama 3’te onayla yapılacak (1.597 aday)
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Tedarikçi</CardDescription>
            <CardTitle className="text-3xl">{suppliers.length || "—"}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Seed: Puffony, Emka, Valery, Konfor, Caretta, Yasin Kaplan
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
            <CardDescription>Başlangıç seed listesi</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {(suppliers.length
              ? suppliers
              : [
                  { id: "1", name: "Puffony" },
                  { id: "2", name: "Emka" },
                  { id: "3", name: "Valery" },
                  { id: "4", name: "Konfor" },
                  { id: "5", name: "Caretta" },
                  { id: "6", name: "Yasin Kaplan" },
                ]
            ).map((s) => (
              <Badge key={s.id} variant="secondary">
                {s.name}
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
            <p>
              Standart stok türleri: giriş, çıkış, iade
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
