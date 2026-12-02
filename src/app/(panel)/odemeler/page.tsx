import { redirect } from "next/navigation";
import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { listAllSuppliers } from "@/lib/suppliers";
import { listSupplierPayments } from "@/lib/payments";
import { getPanelDashboardStats } from "@/lib/panel-stats";
import { formatMoneyTRY } from "@/lib/format";
import { SupplierPaymentsPanel } from "@/components/payments/supplier-payments-panel";
import { LinkButton } from "@/components/ui/link-button";

export default async function OdemelerPage() {
  const profile = await getCurrentProfile();
  if (!isAdmin(profile)) {
    redirect("/hesap-ozeti");
  }

  const [suppliers, paymentsResult, stats] = await Promise.all([
    listAllSuppliers(),
    listSupplierPayments(300),
    getPanelDashboardStats(),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Ödemeler</h1>
          <p className="text-sm text-muted-foreground">
            Tedarikçiye yapılan ödemeler · kalan borç = alış − ödeme
          </p>
        </div>
        <LinkButton href="/hesap-ozeti" variant="outline" size="sm">
          Hesap Özeti
        </LinkButton>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Summary
          label="Toplam alış"
          value={formatMoneyTRY(stats.totalPurchases)}
        />
        <Summary
          label="Toplam ödenen"
          value={formatMoneyTRY(stats.totalPaid)}
          tone="ok"
        />
        <Summary
          label="Kalan borç"
          value={formatMoneyTRY(stats.totalRemaining)}
          tone="danger"
        />
      </div>

      <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
        <h2 className="mb-3 font-semibold">Tedarikçi bakiyeleri</h2>
        <ul className="space-y-2">
          {stats.bySupplierDebt.length === 0 && (
            <li className="text-sm text-muted-foreground">Kayıt yok.</li>
          )}
          {stats.bySupplierDebt.map((s) => (
            <li
              key={s.supplierId}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--melaris-soft)] px-3 py-2"
            >
              <span className="font-medium">{s.name}</span>
              <span className="text-xs text-muted-foreground sm:text-sm">
                Alış {formatMoneyTRY(s.purchased)} · Ödenen{" "}
                {formatMoneyTRY(s.paid)} ·{" "}
                <span className="font-semibold text-destructive tabular-nums">
                  Kalan {formatMoneyTRY(s.total)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <SupplierPaymentsPanel
        suppliers={suppliers}
        payments={paymentsResult.rows}
        debtRows={stats.bySupplierDebt}
        isAdminUser
        tableMissing={paymentsResult.tableMissing || stats.paymentsTableMissing}
      />
    </div>
  );
}

function Summary({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "ok" | "danger";
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={`mt-1 text-2xl font-semibold tabular-nums ${
          tone === "danger"
            ? "text-destructive"
            : tone === "ok"
              ? "text-emerald-700"
              : ""
        }`}
      >
        {value}
      </p>
    </div>
  );
}
