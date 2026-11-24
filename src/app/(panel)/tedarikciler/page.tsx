import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getDemoSuppliers } from "@/lib/demo/store";
import { isDemoMode } from "@/lib/env";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

export default function TedarikcilerPage() {
  const suppliers = isDemoMode() ? getDemoSuppliers() : getDemoSuppliers();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Tedarikçiler</h1>
        <p className="text-sm text-muted-foreground">
          Aşama 3’te ekleme / düzenleme / pasife alma tamamlanacak.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Kayıtlı tedarikçiler</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ad</TableHead>
                <TableHead>Durum</TableHead>
                <TableHead>Not</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {suppliers.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">{s.name}</TableCell>
                  <TableCell>
                    <Badge variant={s.is_active ? "default" : "secondary"}>
                      {s.is_active ? "Aktif" : "Pasif"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {s.notes}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
