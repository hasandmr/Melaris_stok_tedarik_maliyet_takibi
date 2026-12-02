/** Borç hesabında kullanılacak TL tutarı (istemci + sunucu). */
export function paymentAmountTry(row: {
  amount?: number | null;
  amount_try?: number | null;
  currency?: string | null;
  exchange_rate?: number | null;
}): number {
  if (row.amount_try != null && Number.isFinite(Number(row.amount_try))) {
    return Number(row.amount_try);
  }
  const amount = Number(row.amount) || 0;
  if (String(row.currency ?? "TRY").toUpperCase() === "USD") {
    const rate = Number(row.exchange_rate) || 0;
    return Math.round(amount * rate * 100) / 100;
  }
  return amount;
}
