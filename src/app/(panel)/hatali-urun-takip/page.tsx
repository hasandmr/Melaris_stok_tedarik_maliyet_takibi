import {
  istanbulMonthKey,
  listFaultyMonths,
  listFaultyProductTracking,
  shiftMonthKey,
} from "@/lib/faulty-products";
import { FaultyProductTrackingView } from "@/components/faulty-products/faulty-product-tracking-view";

export default async function HataliUrunTakipPage({
  searchParams,
}: {
  searchParams: Promise<{ ay?: string; q?: string }>;
}) {
  const sp = await searchParams;
  const nameQuery = (sp.q ?? "").trim();
  const searching = nameQuery.length >= 2;

  const monthsResult = await listFaultyMonths();
  const current = istanbulMonthKey();
  const dataMonths = monthsResult.months;
  const newestWithData = dataMonths[0] ?? current;
  const oldestWithData = dataMonths.at(-1) ?? current;
  const horizon = shiftMonthKey(current, 1);
  const maxMonth = [newestWithData, current, horizon].sort((a, b) =>
    b.localeCompare(a),
  )[0]!;

  const requested =
    sp.ay && /^\d{4}-\d{2}$/.test(sp.ay) ? sp.ay : current;
  let monthKey = requested;
  if (monthKey > maxMonth) monthKey = maxMonth;
  if (monthKey < oldestWithData && monthKey !== current) {
    if (!dataMonths.includes(monthKey)) monthKey = oldestWithData;
  }

  const months: string[] = [];
  for (
    let key = maxMonth;
    key >= oldestWithData;
    key = shiftMonthKey(key, -1)
  ) {
    months.push(key);
    if (key === oldestWithData) break;
    if (months.length > 60) break;
  }
  if (!months.includes(current)) {
    months.push(current);
    months.sort((a, b) => b.localeCompare(a));
  }
  if (!months.includes(monthKey)) {
    months.push(monthKey);
    months.sort((a, b) => b.localeCompare(a));
  }

  const { rows, tableMissing, error } = monthsResult.tableMissing
    ? { rows: [], tableMissing: true as const, error: undefined }
    : await listFaultyProductTracking(
        searching
          ? { nameQuery, limit: 500 }
          : { monthKey, limit: 2000 },
      );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Hatalı Ürün Takip
        </h1>
        <p className="text-sm text-muted-foreground">
          Aylık sayfalar · isimle tüm aylarda ara · kırmızı = operasyon tamam
        </p>
      </div>
      <FaultyProductTrackingView
        rows={rows}
        months={months}
        monthKey={monthKey}
        maxMonth={maxMonth}
        nameQuery={nameQuery}
        searching={searching}
        tableMissing={tableMissing || monthsResult.tableMissing}
        loadError={error ?? monthsResult.error}
      />
    </div>
  );
}
