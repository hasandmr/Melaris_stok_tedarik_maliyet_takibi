import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { getPanelDashboardStats } from "@/lib/panel-stats";
import { listStockMovements } from "@/lib/stock-queries";
import { formatDateTR, formatMoneyTRY, formatNumberTR } from "@/lib/format";
import { STOCK_TYPE_LABELS } from "@/types/database";
import { LinkButton } from "@/components/ui/link-button";

export default async function HesapOzetiPage() {
  const [profile, stats, movements] = await Promise.all([
    getCurrentProfile(),
    getPanelDashboardStats(),
    listStockMovements({ limit: 150 }),
  ]);
  const admin = isAdmin(profile);

  if (!admin) {
    return <UserQtySummary stats={stats} movements={movements} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Hesap Özeti</h1>
          <p className="text-sm text-muted-foreground">
            Alış ve ödeme özeti · kalan borç = alış − ödeme
          </p>
        </div>
        <div className="flex gap-2">
          <LinkButton href="/odemeler" size="sm">
            Ödeme gir
          </LinkButton>
          <LinkButton href="/raporlar" variant="outline" size="sm">
            Ekstre / Raporlar
          </LinkButton>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryTile
          label="Kalan borç"
          value={formatMoneyTRY(stats.totalRemaining)}
          hint="Alış − ödemeler"
          danger
        />
        <SummaryTile
          label="Bu ay alış"
          value={formatMoneyTRY(stats.monthPurchase)}
          hint="Ay başından beri sipariş"
        />
        <SummaryTile
          label="Toplam alış"
          value={formatMoneyTRY(stats.totalPurchases)}
          hint="Tüm dönem siparişleri"
        />
        <SummaryTile
          label="Toplam ödenen"
          value={formatMoneyTRY(stats.totalPaid)}
          hint="Tüm tedarikçi ödemeleri"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <h2 className="mb-3 font-semibold">Tedarikçi bakiyeleri</h2>
          <ul className="space-y-2">
            {stats.bySupplierDebt.length === 0 && (
              <li className="text-sm text-muted-foreground">Kayıt yok.</li>
            )}
            {stats.bySupplierDebt.map((s) => (
              <li
                key={s.supplierId}
                className="rounded-xl bg-[var(--melaris-soft)] px-3 py-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{s.name}</span>
                  <span className="font-semibold text-destructive tabular-nums">
                    {formatMoneyTRY(s.total)}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Alış {formatMoneyTRY(s.purchased)} · Ödenen{" "}
                  {formatMoneyTRY(s.paid)}
                </p>
              </li>
            ))}
          </ul>
          <div className="mt-4 border-t border-border pt-3 text-sm">
            <div className="flex justify-between">
              <span>Net kalan borç</span>
              <span className="font-semibold text-destructive tabular-nums">
                {formatMoneyTRY(stats.totalRemaining)}
              </span>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <h2 className="mb-3 font-semibold">Alış trendi (6 ay)</h2>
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

      <MovementsTable movements={movements} showMoney />
    </div>
  );
}

function UserQtySummary({
  stats,
  movements,
}: {
  stats: Awaited<ReturnType<typeof getPanelDashboardStats>>;
  movements: Awaited<ReturnType<typeof listStockMovements>>;
}) {
  const bySupplierQty = [...stats.bySupplierDebt]
    .filter((s) => s.purchasedQty > 0)
    .sort((a, b) => b.purchasedQty - a.purchasedQty);
  const maxTrendQty = Math.max(1, ...stats.trend.map((t) => t.qty));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Hesap Özeti</h1>
          <p className="text-sm text-muted-foreground">
            Alış adet özeti · tutar bilgisi yalnızca yöneticide görünür
          </p>
        </div>
        <LinkButton href="/raporlar" variant="outline" size="sm">
          Raporlar
        </LinkButton>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryTile
          label="Bu ay alış"
          value={`${formatNumberTR(stats.monthQty, 3)} adet`}
          hint="Ay başından beri sipariş"
        />
        <SummaryTile
          label="Toplam alış"
          value={`${formatNumberTR(stats.totalQty, 3)} adet`}
          hint="Tüm dönem siparişleri"
        />
        <SummaryTile
          label="Alış hareketi"
          value={`${stats.totalInCount}`}
          hint="Toplam depo giriş satırı"
        />
        <SummaryTile
          label="Son 7 gün"
          value={`${stats.openInCount} hareket`}
          hint="Yakın dönem giriş"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <h2 className="mb-3 font-semibold">Tedarikçiye göre adet</h2>
          <ul className="space-y-2">
            {bySupplierQty.length === 0 && (
              <li className="text-sm text-muted-foreground">Kayıt yok.</li>
            )}
            {bySupplierQty.map((s) => (
              <li
                key={s.supplierId}
                className="flex items-center justify-between gap-2 rounded-xl bg-[var(--melaris-soft)] px-3 py-2"
              >
                <span className="font-medium">{s.name}</span>
                <span className="font-semibold tabular-nums">
                  {formatNumberTR(s.purchasedQty, 3)} adet
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4 border-t border-border pt-3 text-sm">
            <div className="flex justify-between">
              <span>Toplam adet</span>
              <span className="font-semibold tabular-nums">
                {formatNumberTR(stats.totalQty, 3)} adet
              </span>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <h2 className="mb-3 font-semibold">Alış adet trendi (6 ay)</h2>
          <div className="flex h-40 items-end gap-2">
            {stats.trend.map((t) => (
              <div
                key={t.label}
                className="flex flex-1 flex-col items-center gap-1"
              >
                <div
                  className="w-full rounded-t bg-[var(--melaris-brand)]"
                  style={{
                    height: `${Math.max(6, (t.qty / maxTrendQty) * 100)}%`,
                  }}
                  title={`${formatNumberTR(t.qty, 3)} adet`}
                />
                <span className="text-[10px] capitalize text-muted-foreground">
                  {t.label}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <MovementsTable movements={movements} showMoney={false} />
    </div>
  );
}

function MovementsTable({
  movements,
  showMoney,
}: {
  movements: Awaited<ReturnType<typeof listStockMovements>>;
  showMoney: boolean;
}) {
  return (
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
              <th className="p-3 text-right">
                {showMoney ? "Tutar" : "Adet"}
              </th>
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
                    showMoney &&
                    (m.movement_type === "out" ||
                      m.movement_type === "damaged")
                      ? "text-emerald-700"
                      : showMoney
                        ? "text-destructive"
                        : ""
                  }`}
                >
                  {showMoney
                    ? formatMoneyTRY(Number(m.total_amount))
                    : `${formatNumberTR(Number(m.quantity), 3)} adet`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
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
