import {
  istanbulMonthKey,
  listReturnMonths,
  listReturnTracking,
  shiftMonthKey,
} from "@/lib/returns";
import { ReturnTrackingView } from "@/components/returns/return-tracking-view";

export default async function IadeTakipPage({
  searchParams,
}: {
  searchParams: Promise<{ ay?: string }>;
}) {
  const sp = await searchParams;
  const current = istanbulMonthKey();
  const requested =
    sp.ay && /^\d{4}-\d{2}$/.test(sp.ay) ? sp.ay : current;

  // Ay listesi + seçili ay verisi paralel
  const [monthsResult, initialTracking] = await Promise.all([
    listReturnMonths(),
    listReturnTracking({ monthKey: requested, limit: 2000 }),
  ]);

  const dataMonths = monthsResult.months;
  const newestWithData = dataMonths[0] ?? current;
  const oldestWithData = dataMonths.at(-1) ?? current;
  const horizon = shiftMonthKey(current, 1);
  const maxMonth = [newestWithData, current, horizon].sort((a, b) =>
    b.localeCompare(a),
  )[0]!;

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

  const tracking =
    monthsResult.tableMissing
      ? { rows: [], tableMissing: true as const, error: undefined }
      : monthKey === requested
        ? initialTracking
        : await listReturnTracking({ monthKey, limit: 2000 });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">İade Takip</h1>
        <p className="text-sm text-muted-foreground">
          Aylık sayfalar · yalnızca iadesi olan günler · sarı onay / yeşil tamam
        </p>
      </div>
      <ReturnTrackingView
        rows={tracking.rows}
        months={months}
        monthKey={monthKey}
        maxMonth={maxMonth}
        tableMissing={tracking.tableMissing || monthsResult.tableMissing}
        loadError={tracking.error ?? monthsResult.error}
      />
    </div>
  );
}
