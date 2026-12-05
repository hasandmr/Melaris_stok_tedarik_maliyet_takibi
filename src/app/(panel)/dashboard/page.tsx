import Link from "next/link";
import {
  AlertTriangle,
  BarChart3,
  Package,
  PackageMinus,
  Ruler,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Truck,
  Warehouse,
  Wallet,
} from "lucide-react";
import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { getPanelDashboardStats } from "@/lib/panel-stats";
import { formatDateTR, formatMoneyTRY, formatNumberTR } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/link-button";

type Stats = Awaited<ReturnType<typeof getPanelDashboardStats>>;

export default async function DashboardPage() {
  let profile = null;
  let stats: Stats = {
    openInCount: 0,
    monthPurchase: 0,
    monthQty: 0,
    totalInCount: 0,
    totalPurchases: 0,
    totalQty: 0,
    totalPaid: 0,
    totalRemaining: 0,
    paymentsTableMissing: false,
    recentIns: [],
    trend: [],
    bySupplierDebt: [],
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

  const admin = isAdmin(profile);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
            Hoş Geldiniz, {profile?.full_name ?? "—"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {admin
              ? "Melaris Halı tedarik paneli · stok, sipariş ve borç özeti"
              : "Melaris Halı tedarik paneli · adet ve sipariş özeti"}
          </p>
        </div>
        <LinkButton href="/satin-alma">
          <ShoppingCart className="size-4" />
          Yeni Sipariş Ver
        </LinkButton>
      </div>

      {admin ? <AdminDashboard stats={stats} /> : <UserDashboard stats={stats} />}
    </div>
  );
}

function UserDashboard({ stats }: { stats: Stats }) {
  const byQty = [...stats.bySupplierDebt]
    .filter((s) => s.purchasedQty > 0)
    .sort((a, b) => b.purchasedQty - a.purchasedQty);
  const top = byQty[0];
  const second = byQty[1];
  const restQty = byQty.slice(2).reduce((s, x) => s + x.purchasedQty, 0);
  const maxTrend = Math.max(1, ...stats.trend.map((t) => t.qty), 1);

  const shortcuts = [
    { href: "/siparislerim", label: "Siparişlerim", icon: ShoppingBag },
    { href: "/satin-alma", label: "Satın Alma", icon: Truck },
    { href: "/hesap-ozeti", label: "Hesap Özeti", icon: Wallet },
    { href: "/iade-takip", label: "İade Takip", icon: PackageMinus },
    { href: "/stok-takibi", label: "Stok Takibi", icon: Warehouse },
    {
      href: "/ozel-ebat-stok-takibi",
      label: "Özel ebat",
      icon: Ruler,
    },
    {
      href: "/hatali-urun-takip",
      label: "Hatalı Ürün",
      icon: AlertTriangle,
    },
  ];

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Son 7 gün giriş"
          value={`${stats.openInCount} hareket`}
          hint="Depo giriş hareketi"
          icon={<ShoppingCart className="size-5 text-[var(--melaris-brand)]" />}
        />
        <StatCard
          label="Bu ay alış"
          value={`${formatNumberTR(stats.monthQty, 3)} adet`}
          hint="Bu ay sipariş adedi"
          icon={
            <TrendingUp className="size-5 text-[var(--melaris-brand-dark)]" />
          }
        />
        <StatCard
          label="Toplam alış"
          value={`${formatNumberTR(stats.totalQty, 3)} adet`}
          hint="Tüm dönem sipariş adedi"
          icon={<Package className="size-5 text-[var(--melaris-brand)]" />}
        />
        <StatCard
          label="Alış satırı"
          value={`${stats.totalInCount}`}
          hint="Toplam depo giriş kaydı"
          icon={<BarChart3 className="size-5 text-muted-foreground" />}
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <QtyCard
          title="En çok alış"
          value={
            top
              ? `${formatNumberTR(top.purchasedQty, 3)} adet`
              : "—"
          }
          note={top ? top.name : "Henüz alış yok"}
          icon={<Package className="size-5" />}
        />
        <QtyCard
          title="İkinci tedarikçi"
          value={
            second
              ? `${formatNumberTR(second.purchasedQty, 3)} adet`
              : "—"
          }
          note={second ? second.name : "—"}
          icon={<Truck className="size-5" />}
        />
        <QtyCard
          title="Diğer tedarikçiler"
          value={`${formatNumberTR(restQty, 3)} adet`}
          note={`${Math.max(0, byQty.length - 2)} tedarikçi`}
          icon={<Warehouse className="size-5" />}
        />
      </div>

      <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
        <h2 className="mb-3 font-semibold">Hızlı erişim</h2>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {shortcuts.map((s) => (
            <Link
              key={s.href}
              href={s.href}
              className="flex items-center gap-2.5 rounded-xl border border-border px-3 py-2.5 text-sm transition-colors hover:bg-[var(--melaris-soft)]"
            >
              <s.icon className="size-4 text-[var(--melaris-brand)]" />
              {s.label}
            </Link>
          ))}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <RecentInsList stats={stats} showMoney={false} />
        <TrendChart
          title="Alış adet trendi (6 ay)"
          stats={stats}
          mode="qty"
          max={maxTrend}
        />
      </div>
    </>
  );
}

function AdminDashboard({ stats }: { stats: Stats }) {
  const topDebt = stats.bySupplierDebt[0]?.total ?? 0;
  const secondDebt = stats.bySupplierDebt[1]?.total ?? 0;
  const restDebt = stats.bySupplierDebt
    .slice(2)
    .reduce((s, x) => s + x.total, 0);
  const maxTrend = Math.max(1, ...stats.trend.map((t) => t.amount), 1);

  return (
    <>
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
          icon={
            <TrendingUp className="size-5 text-[var(--melaris-brand-dark)]" />
          }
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
        <RecentInsList stats={stats} showMoney />
        <TrendChart
          title="Alış trendi (6 ay)"
          stats={stats}
          mode="amount"
          max={maxTrend}
        />
      </div>
    </>
  );
}

function RecentInsList({
  stats,
  showMoney,
}: {
  stats: Stats;
  showMoney: boolean;
}) {
  return (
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
                {formatDateTR(m.movedAt)} · {m.supplier}
                {showMoney && ` · ${formatNumberTR(m.qty, 3)} adet`}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <Badge variant="secondary">Depo girişi</Badge>
              <span className="text-sm font-medium tabular-nums">
                {showMoney
                  ? formatMoneyTRY(m.amount)
                  : `${formatNumberTR(m.qty, 3)} adet`}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function TrendChart({
  title,
  stats,
  mode,
  max,
}: {
  title: string;
  stats: Stats;
  mode: "amount" | "qty";
  max: number;
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <h2 className="mb-4 font-semibold">{title}</h2>
      <div className="flex h-48 items-end gap-2 px-1">
        {stats.trend.map((t) => {
          const value = mode === "qty" ? t.qty : t.amount;
          return (
            <div
              key={t.label}
              className="flex flex-1 flex-col items-center gap-1"
            >
              <div
                className="w-full rounded-t-md bg-[var(--melaris-brand)]/85"
                style={{
                  height: `${Math.max(4, (value / max) * 100)}%`,
                }}
                title={
                  mode === "qty"
                    ? `${formatNumberTR(t.qty, 3)} adet`
                    : formatMoneyTRY(t.amount)
                }
              />
              <span className="text-[10px] text-muted-foreground capitalize">
                {t.label}
              </span>
            </div>
          );
        })}
      </div>
    </section>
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

function QtyCard({
  title,
  value,
  note,
  icon,
}: {
  title: string;
  value: string;
  note: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="mb-2 flex items-center justify-between text-muted-foreground">
        <p className="text-sm font-medium text-foreground">{title}</p>
        <span>{icon}</span>
      </div>
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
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
