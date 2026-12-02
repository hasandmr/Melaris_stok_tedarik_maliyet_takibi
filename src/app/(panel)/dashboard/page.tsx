import Link from "next/link";
import {
  AlertTriangle,
  BarChart3,
  Package,
  ShoppingCart,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { getCurrentProfile } from "@/lib/auth";
import { getPanelDashboardStats } from "@/lib/panel-stats";
import { formatDateTR, formatMoneyTRY, formatNumberTR } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/link-button";

export default async function DashboardPage() {
  let profile = null;
  let stats = {
    openInCount: 0,
    monthPurchase: 0,
    monthQty: 0,
    totalInCount: 0,
    totalPurchases: 0,
    totalQty: 0,
    totalPaid: 0,
    totalRemaining: 0,
    paymentsTableMissing: false,
    recentIns: [] as Array<{
      id: string;
      name: string;
      movedAt: string;
      amount: number;
      qty: number;
      supplier: string;
    }>,
    trend: [] as Array<{ label: string; amount: number; qty: number }>,
    bySupplierDebt: [] as Array<{
      supplierId: string;
      name: string;
      purchased: number;
      purchasedQty: number;
      paid: number;
      total: number;
    }>,
  };

  try {
    profile = await getCurrentProfile();
  } catch {
    /* layout zaten korur */
  }

  try {
    stats = await getPanelDashboardStats();
  } catch {
    /* boş özet */
  }

  const topDebt = stats.bySupplierDebt[0]?.total ?? 0;
  const secondDebt = stats.bySupplierDebt[1]?.total ?? 0;
  const restDebt = stats.bySupplierDebt
    .slice(2)
    .reduce((s, x) => s + x.total, 0);
  const maxTrend = Math.max(1, ...stats.trend.map((t) => t.amount), 1);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
            Hoş Geldiniz, {profile?.full_name ?? "—"}
          </h1>
          <p className="text-sm text-muted-foreground">
            Melaris Halı tedarik paneli · stok ve sipariş özeti
          </p>
        </div>
        <LinkButton href="/satin-alma">
          <ShoppingCart className="size-4" />
          Yeni Sipariş Ver
        </LinkButton>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Son 7 gün giriş"
          value={`${stats.openInCount} hareket`}
          hint="Depo giriş hareketi"
          icon={<ShoppingCart className="size-5 text-[var(--melaris-brand)]" />}
        />
        <StatCard
          label="Bu ay alış"
          value={formatMoneyTRY(stats.monthPurchase)}
          hint="Bu ay yapılan sipariş tutarı"
          icon={<TrendingUp className="size-5 text-[var(--melaris-brand-dark)]" />}
        />
        <StatCard
          label="Kalan tedarikçi borcu"
          value={formatMoneyTRY(stats.totalRemaining)}
          hint="Alış − ödemeler"
          valueClass="text-destructive"
          icon={<BarChart3 className="size-5 text-muted-foreground" />}
        />
        <StatCard
          label="Toplam ödenen"
          value={formatMoneyTRY(stats.totalPaid)}
          hint="Tüm tedarikçi ödemeleri"
          icon={<Wallet className="size-5 text-[var(--melaris-brand)]" />}
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <PayCard
          title="En yüksek kalan borç"
          amount={topDebt}
          note={
            stats.bySupplierDebt[0]
              ? `${stats.bySupplierDebt[0].name} · ödenen ${formatMoneyTRY(stats.bySupplierDebt[0].paid)}`
              : "Henüz alış yok"
          }
          tone="danger"
          icon={<AlertTriangle className="size-5" />}
        />
        <PayCard
          title="İkinci tedarikçi"
          amount={secondDebt}
          note={
            stats.bySupplierDebt[1]
              ? `${stats.bySupplierDebt[1].name} · ödenen ${formatMoneyTRY(stats.bySupplierDebt[1].paid)}`
              : "—"
          }
          tone="warn"
          icon={<Package className="size-5" />}
        />
        <PayCard
          title="Diğer tedarikçiler"
          amount={restDebt}
          note={`${Math.max(0, stats.bySupplierDebt.length - 2)} tedarikçi · toplam ödenen ${formatMoneyTRY(stats.totalPaid)}`}
          tone="neutral"
          icon={<Wallet className="size-5" />}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Son alış hareketleri</h2>
            <Link
              href="/siparislerim"
              className="text-sm text-[var(--melaris-brand-dark)] underline-offset-4 hover:underline"
            >
              Tümünü Gör
            </Link>
          </div>
          <ul className="space-y-3">
            {stats.recentIns.length === 0 && (
              <li className="py-6 text-center text-sm text-muted-foreground">
                Henüz alış hareketi yok.{" "}
                <Link href="/satin-alma" className="underline">
                  Satın alma
                </Link>{" "}
                ile başlayın.
              </li>
            )}
            {stats.recentIns.map((m) => (
              <li
                key={m.id}
                className="flex items-center justify-between gap-3 border-b border-border/70 pb-3 last:border-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{m.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTR(m.movedAt)} · {m.supplier} ·{" "}
                    {formatNumberTR(m.qty, 3)} adet
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Badge variant="secondary">Depo girişi</Badge>
                  <span className="text-sm font-medium tabular-nums">
                    {formatMoneyTRY(m.amount)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <h2 className="mb-4 font-semibold">Alış trendi (6 ay)</h2>
          <div className="flex h-48 items-end gap-2 px-1">
            {stats.trend.map((t) => (
              <div
                key={t.label}
                className="flex flex-1 flex-col items-center gap-1"
              >
                <div
                  className="w-full rounded-t-md bg-[var(--melaris-brand)]/85"
                  style={{
                    height: `${Math.max(4, (t.amount / maxTrend) * 100)}%`,
                  }}
                  title={formatMoneyTRY(t.amount)}
                />
                <span className="text-[10px] text-muted-foreground capitalize">
                  {t.label}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  hint,
  icon,
  valueClass,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: React.ReactNode;
  valueClass?: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-xs text-muted-foreground">{label}</p>
        {icon}
      </div>
      <p className={`text-xl font-semibold tabular-nums ${valueClass ?? ""}`}>
        {value}
      </p>
      {hint && (
        <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}

function PayCard({
  title,
  amount,
  note,
  tone,
  icon,
}: {
  title: string;
  amount: number;
  note: string;
  tone: "danger" | "warn" | "neutral";
  icon: React.ReactNode;
}) {
  const color =
    tone === "danger"
      ? "text-destructive"
      : tone === "warn"
        ? "text-[var(--melaris-brand-dark)]"
        : "text-foreground";
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="mb-2 flex items-center justify-between text-muted-foreground">
        <p className="text-sm font-medium text-foreground">{title}</p>
        <span className={color}>{icon}</span>
      </div>
      <p className={`text-2xl font-semibold tabular-nums ${color}`}>
        {formatMoneyTRY(amount)}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
    </div>
  );
}
