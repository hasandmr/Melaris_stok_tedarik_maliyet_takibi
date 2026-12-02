"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { formatInTimeZone } from "date-fns-tz";
import type { PaymentCurrency, Supplier } from "@/types/database";
import type { SupplierPaymentRow } from "@/lib/payments";
import { paymentAmountTry } from "@/lib/payment-amount";
import { runMutation } from "@/lib/client-mutation";
import { formatDateTR, formatMoneyTRY, formatMoneyUSD } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

const TZ = "Europe/Istanbul";

type DebtRow = {
  supplierId: string;
  name: string;
  purchased: number;
  paid: number;
  total: number;
};

function formatPaymentAmount(p: SupplierPaymentRow): string {
  const currency = (p.currency ?? "TRY").toUpperCase() as PaymentCurrency;
  const amount = Number(p.amount) || 0;
  if (currency === "USD") {
    const tryAmt = paymentAmountTry(p);
    const rate = Number(p.exchange_rate) || 0;
    return `${formatMoneyUSD(amount)} · ${formatMoneyTRY(tryAmt)}${
      rate > 0 ? ` (kur ${rate})` : ""
    }`;
  }
  return formatMoneyTRY(amount);
}

export function SupplierPaymentsPanel({
  suppliers,
  payments,
  debtRows,
  isAdminUser,
  tableMissing,
}: {
  suppliers: Supplier[];
  payments: SupplierPaymentRow[];
  debtRows: DebtRow[];
  isAdminUser: boolean;
  tableMissing?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? "");
  const [currency, setCurrency] = useState<PaymentCurrency>("TRY");
  const [amount, setAmount] = useState("");
  const [exchangeRate, setExchangeRate] = useState("");
  const [paidAt, setPaidAt] = useState(
    formatInTimeZone(new Date(), TZ, "yyyy-MM-dd"),
  );
  const [note, setNote] = useState("");

  const activeSuppliers = useMemo(
    () =>
      suppliers
        .filter((s) => s.is_active)
        .sort((a, b) => a.name.localeCompare(b.name, "tr")),
    [suppliers],
  );

  const selectedDebt = debtRows.find((d) => d.supplierId === supplierId);

  const tryPreview = useMemo(() => {
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) return null;
    if (currency === "TRY") return amt;
    const rate = Number(exchangeRate);
    if (!Number.isFinite(rate) || rate <= 0) return null;
    return Math.round(amt * rate * 100) / 100;
  }, [amount, currency, exchangeRate]);

  function submit() {
    startTransition(async () => {
      const res = await runMutation("createSupplierPayment", {
        supplier_id: supplierId,
        amount,
        currency,
        exchange_rate: currency === "USD" ? exchangeRate : null,
        paid_at: paidAt,
        note: note.trim() || null,
      });
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success(res.success ?? "Ödeme kaydedildi");
      setAmount("");
      setNote("");
      if (currency === "USD") setExchangeRate("");
      window.location.reload();
    });
  }

  const canSubmit =
    Boolean(supplierId) &&
    Boolean(amount) &&
    (currency === "TRY" || Boolean(exchangeRate));

  if (tableMissing) {
    return (
      <Alert variant="destructive">
        <AlertDescription>
          Ödeme tablosu henüz kurulmamış. Supabase SQL Editor’de
          `20260329120000_supplier_payments.sql` migration’ını çalıştırın.
          USD için `20260330120000_supplier_payments_currency.sql`; insert
          yetkisi için `20260330140000_supplier_payments_insert_admin_only.sql`
          gerekir.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
        <h2 className="mb-1 text-base font-semibold">Ödeme kaydet</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          TL veya USD ödeme girin. USD’de kuru siz yazarsınız; borç hesabı TL
          karşılığıyla güncellenir (alış − ödemeler).
        </p>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <div className="space-y-1.5">
            <Label htmlFor="pay-supplier">Tedarikçi</Label>
            <select
              id="pay-supplier"
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
            >
              {activeSuppliers.length === 0 && (
                <option value="">Tedarikçi yok</option>
              )}
              {activeSuppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            {selectedDebt && (
              <p className="text-xs text-muted-foreground">
                Kalan:{" "}
                <span className="font-medium text-destructive tabular-nums">
                  {formatMoneyTRY(selectedDebt.total)}
                </span>
                {" · "}Alış {formatMoneyTRY(selectedDebt.purchased)} · Ödenen{" "}
                {formatMoneyTRY(selectedDebt.paid)}
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pay-currency">Para birimi</Label>
            <select
              id="pay-currency"
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
              value={currency}
              onChange={(e) =>
                setCurrency(e.target.value as PaymentCurrency)
              }
            >
              <option value="TRY">TL (₺)</option>
              <option value="USD">Dolar ($)</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pay-amount">
              Tutar {currency === "USD" ? "($)" : "(₺)"}
            </Label>
            <Input
              id="pay-amount"
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={currency === "USD" ? "Örn. 500" : "Örn. 15000"}
            />
          </div>
          {currency === "USD" && (
            <div className="space-y-1.5">
              <Label htmlFor="pay-rate">Kur (1 USD = ? TL)</Label>
              <Input
                id="pay-rate"
                type="number"
                min="0.000001"
                step="0.0001"
                value={exchangeRate}
                onChange={(e) => setExchangeRate(e.target.value)}
                placeholder="Örn. 34.50"
              />
              {tryPreview != null && (
                <p className="text-xs text-muted-foreground">
                  TL karşılığı:{" "}
                  <span className="font-medium tabular-nums text-foreground">
                    {formatMoneyTRY(tryPreview)}
                  </span>
                </p>
              )}
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="pay-date">Ödeme tarihi</Label>
            <Input
              id="pay-date"
              type="date"
              value={paidAt}
              onChange={(e) => setPaidAt(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pay-note">Not (opsiyonel)</Label>
            <Input
              id="pay-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Havale / dönem"
            />
          </div>
        </div>
        <div className="mt-4">
          <Button
            type="button"
            disabled={pending || !canSubmit}
            onClick={submit}
          >
            {pending ? "Kaydediliyor…" : "Ödemeyi kaydet"}
          </Button>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card shadow-sm">
        <div className="border-b border-border px-4 py-3">
          <h2 className="font-semibold">
            Ödeme geçmişi{" "}
            <span className="text-sm font-normal text-muted-foreground">
              · {payments.length} kayıt
            </span>
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="p-3">Tarih</th>
                <th className="p-3">Tedarikçi</th>
                <th className="p-3">Birim</th>
                <th className="p-3">Not</th>
                <th className="p-3 text-right">Tutar</th>
                {isAdminUser && <th className="p-3 font-medium">İşlem</th>}
              </tr>
            </thead>
            <tbody>
              {payments.length === 0 && (
                <tr>
                  <td
                    colSpan={isAdminUser ? 6 : 5}
                    className="p-6 text-center text-muted-foreground"
                  >
                    Henüz ödeme yok.
                  </td>
                </tr>
              )}
              {payments.map((p) => {
                const cur = (p.currency ?? "TRY").toUpperCase();
                return (
                  <tr key={p.id} className="border-b last:border-0">
                    <td className="p-3 whitespace-nowrap">
                      {formatDateTR(p.paid_at)}
                    </td>
                    <td className="p-3 font-medium">
                      {p.suppliers?.name ?? "—"}
                    </td>
                    <td className="p-3 whitespace-nowrap text-muted-foreground">
                      {cur === "USD" ? "USD" : "TL"}
                    </td>
                    <td className="max-w-[240px] truncate p-3 text-muted-foreground">
                      {p.note ?? "—"}
                    </td>
                    <td className="p-3 text-right font-semibold tabular-nums text-emerald-700">
                      {formatPaymentAmount(p)}
                    </td>
                    {isAdminUser && (
                      <td className="p-3">
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          disabled={pending}
                          onClick={() =>
                            startTransition(async () => {
                              if (!confirm("Bu ödeme silinsin mi?")) return;
                              const res = await runMutation(
                                "deleteSupplierPayment",
                                { id: p.id },
                              );
                              if (res.error) {
                                toast.error(res.error);
                                return;
                              }
                              toast.success(res.success ?? "Silindi");
                              window.location.reload();
                            })
                          }
                        >
                          Sil
                        </Button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
