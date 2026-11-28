import { formatInTimeZone } from "date-fns-tz";
import { tr } from "date-fns/locale";
import { ChevronDown } from "lucide-react";
import type { StockMovementRow } from "@/lib/stock-queries";
import { groupRowsByDay, toReportRows } from "@/lib/reports";
import {
  formatDateTimeTR,
  formatMoneyTRY,
  formatNumberTR,
} from "@/lib/format";
import { Badge } from "@/components/ui/badge";

const TZ = "Europe/Istanbul";

type Props = {
  movements: StockMovementRow[];
};

function dayHeading(dayKey: string): string {
  return formatInTimeZone(new Date(`${dayKey}T12:00:00+03:00`), TZ, "dd.MM.yyyy EEEE", {
    locale: tr,
  });
}

export function OrdersByDay({ movements }: Props) {
  const groups = groupRowsByDay(toReportRows(movements));

  if (groups.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground shadow-sm">
        Henüz alış kaydı yok.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {groups.map((g, index) => (
        <details
          key={g.dayKey}
          className="group overflow-hidden rounded-2xl border border-border bg-card shadow-sm open:shadow-md"
          open={index === 0}
        >
          <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/40 [&::-webkit-details-marker]:hidden">
            <ChevronDown
              className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
              aria-hidden
            />
            <div className="min-w-0 flex-1">
              <p className="font-medium capitalize">{dayHeading(g.dayKey)}</p>
              <p className="text-xs text-muted-foreground">
                {g.rows.length} kalem · {formatNumberTR(g.totalQty, 3)} adet
              </p>
            </div>
            <p className="shrink-0 text-sm font-semibold tabular-nums">
              {formatMoneyTRY(g.totalAmount)}
            </p>
          </summary>

          <div className="border-t border-border">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="p-3 font-medium">Saat</th>
                    <th className="p-3 font-medium">Ad soyad</th>
                    <th className="p-3 font-medium">Ürün</th>
                    <th className="p-3 font-medium">Tedarikçi</th>
                    <th className="p-3 font-medium">Not</th>
                    <th className="p-3 text-right font-medium">Adet</th>
                    <th className="p-3 text-right font-medium">Tutar</th>
                    <th className="p-3 font-medium">Durum</th>
                  </tr>
                </thead>
                <tbody>
                  {g.rows.map((r) => {
                    const time = formatDateTimeTR(r.movedAt).split(" ").pop() ?? "—";
                    return (
                      <tr key={r.id} className="border-b last:border-0">
                        <td className="p-3 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                          {time}
                        </td>
                        <td className="p-3 font-medium">
                          {r.customerName || "—"}
                        </td>
                        <td className="p-3 font-medium">{r.productName}</td>
                        <td className="p-3">{r.supplierName}</td>
                        <td className="max-w-[220px] truncate p-3 text-muted-foreground">
                          {r.note ?? "—"}
                        </td>
                        <td className="p-3 text-right tabular-nums">
                          {formatNumberTR(r.quantity, 3)}
                        </td>
                        <td className="p-3 text-right font-medium tabular-nums">
                          {formatMoneyTRY(r.totalAmount)}
                        </td>
                        <td className="p-3">
                          <Badge variant="secondary">Depoya alındı</Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </details>
      ))}
    </div>
  );
}
