import { getPanelDashboardStats } from "@/lib/panel-stats";
import { listStockMovements } from "@/lib/stock-queries";
import { formatDateTR, formatMoneyTRY } from "@/lib/format";
import { STOCK_TYPE_LABELS } from "@/types/database";
import { LinkButton } from "@/components/ui/link-button";

export default async function HesapOzetiPage() {
  const [stats, movements] = await Promise.all([
    getPanelDashboardStats(),
    listStockMovements({ limit: 150 }),
  ]);

  const totalDebt = stats.bySupplierDebt.reduce((s, x) => s + x.total, 0);
  const collections = movements
    .filter((m) => m.movement_type === "out")
    .reduce((s, m) => s + (Number(m.total_amount) || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Hesap Özeti</h1>
          <p className="text-sm text-muted-foreground">
            Melaris Halı — tedarikçi bazlı alış özeti (stok hareketlerinden)
          </p>
        </div>
        <div className="flex gap-2">
          <LinkButton href="/raporlar" variant="outline" size="sm">
            Ekstre / Raporlar
          </LinkButton>
          <LinkButton href="/stok-indirme" size="sm">
            Stok İndir
          </LinkButton>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryTile
          label="Güncel alış toplamı"
          value={formatMoneyTRY(totalDebt)}
          hint="Borç (girişler)"
          danger
        />
        <SummaryTile
          label="Stok maliyeti"
          value={formatMoneyTRY(stats.stockCost)}
          hint="Mevcut depo"
        />
        <SummaryTile
          label="Bu ay alış"
          value={formatMoneyTRY(stats.monthPurchase)}
          hint="Ay başından beri"
        />
        <SummaryTile
          label="Çıkış tutarı"
          value={formatMoneyTRY(collections)}
          hint="Depo çıkışları"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <h2 className="mb-3 font-semibold">Tedarikçi bazlı alış</h2>
          <ul className="space-y-2">
            {stats.bySupplierDebt.length === 0 && (
              <li className="text-sm text-muted-foreground">Kayıt yok.</li>
            )}
            {stats.bySupplierDebt.map((s) => (
              <li
                key={s.supplierId}
                className="flex items-center justify-between rounded-xl bg-[var(--melaris-soft)] px-3 py-2"
              >
                <span className="font-medium">{s.name}</span>
                <span className="font-semibold text-destructive tabular-nums">
                  {formatMoneyTRY(s.total)}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4 border-t border-border pt-3 text-sm">
            <div className="flex justify-between">
              <span>Net alış bakiyesi</span>
              <span className="font-semibold text-destructive tabular-nums">
                {formatMoneyTRY(totalDebt)}
              </span>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <h2 className="mb-3 font-semibold">Ödeme & borç trendi (6 ay)</h2>
          <div className="flex h-40 items-end gap-2">
            {stats.trend.map((t) => {
              const max = Math.max(1, ...stats.trend.map((x) => x.amount));
              return (
                <div
                  key={t.label}
                  className="flex flex-1 flex-col items-center gap-1"
                >
                  <div
                    className="w-full rounded-t bg-[var(--melaris-brand)]"
                    style={{
                      height: `${Math.max(6, (t.amount / max) * 100)}%`,
                    }}
                  />
                  <span className="text-[10px] capitalize text-muted-foreground">
                    {t.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-border bg-card shadow-sm">
        <div className="border-b border-border px-4 py-3">
          <h2 className="font-semibold">
            Hesap hareketleri{" "}
            <span className="text-sm font-normal text-muted-foreground">
              · {movements.length} işlem
            </span>
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="p-3">Tarih</th>
                <th className="p-3">Açıklama</th>
                <th className="p-3">Tür</th>
                <th className="p-3">Tedarikçi</th>
                <th className="p-3 text-right">Tutar</th>
              </tr>
            </thead>
            <tbody>
              {movements.map((m) => (
                <tr key={m.id} className="border-b last:border-0">
                  <td className="p-3 whitespace-nowrap">
                    {formatDateTR(m.moved_at)}
                  </td>
                  <td className="p-3">{m.product_name_snapshot}</td>
                  <td className="p-3">
                    {STOCK_TYPE_LABELS[m.movement_type] ?? m.movement_type}
                  </td>
                  <td className="p-3">{m.suppliers?.name ?? "—"}</td>
                  <td
                    className={`p-3 text-right font-medium tabular-nums ${
                      m.movement_type === "out" || m.movement_type === "damaged"
                        ? "text-emerald-700"
                        : "text-destructive"
                    }`}
                  >
                    {formatMoneyTRY(Number(m.total_amount))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function SummaryTile({
  label,
  value,
  hint,
  danger,
}: {
  label: string;
  value: string;
  hint: string;
  danger?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={`mt-1 text-2xl font-semibold tabular-nums ${
          danger ? "text-destructive" : ""
        }`}
      >
        {value}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}
