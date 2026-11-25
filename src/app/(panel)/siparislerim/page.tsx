import { listStockMovements } from "@/lib/stock-queries";
import { formatDateTimeTR, formatMoneyTRY, formatNumberTR } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/link-button";

export default async function SiparislerimPage() {
  const movements = await listStockMovements({
    type: "in",
    limit: 200,
  });

  // SIP- notu olanları öne al; yoksa tüm girişler
  const rows = movements;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Siparişlerim</h1>
          <p className="text-sm text-muted-foreground">
            Depo giriş hareketleri · satın alma kayıtları
          </p>
        </div>
        <LinkButton href="/satin-alma">Yeni Sipariş Ver</LinkButton>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="p-3">Tarih</th>
              <th className="p-3">Ürün</th>
              <th className="p-3">Tedarikçi</th>
              <th className="p-3">Not / Sipariş</th>
              <th className="p-3 text-right">Adet</th>
              <th className="p-3 text-right">Tutar</th>
              <th className="p-3">Durum</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={7}
                  className="p-8 text-center text-muted-foreground"
                >
                  Henüz alış kaydı yok.
                </td>
              </tr>
            )}
            {rows.map((m) => (
              <tr key={m.id} className="border-b last:border-0">
                <td className="p-3 whitespace-nowrap text-xs">
                  {formatDateTimeTR(m.moved_at)}
                </td>
                <td className="p-3 font-medium">{m.product_name_snapshot}</td>
                <td className="p-3">{m.suppliers?.name ?? "—"}</td>
                <td className="max-w-[220px] truncate p-3 text-muted-foreground">
                  {m.note ?? "—"}
                </td>
                <td className="p-3 text-right tabular-nums">
                  {formatNumberTR(Number(m.quantity), 3)}
                </td>
                <td className="p-3 text-right font-medium tabular-nums">
                  {formatMoneyTRY(Number(m.total_amount))}
                </td>
                <td className="p-3">
                  <Badge variant="secondary">Depoya alındı</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
