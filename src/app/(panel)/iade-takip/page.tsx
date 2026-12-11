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
  const monthsResult = await listReturnMonths();
  const current = istanbulMonthKey();
  const dataMonths = monthsResult.months; // yeniden eskiye
  const newestWithData = dataMonths[0] ?? current;
  const oldestWithData = dataMonths.at(-1) ?? current;
  // Bugün + 1 ay ve verisi olan ileri aylar gezilebilsin
  const horizon = shiftMonthKey(current, 1);
  const maxMonth = [newestWithData, current, horizon].sort((a, b) =>
    b.localeCompare(a),
  )[0]!;

  const requested =
    sp.ay && /^\d{4}-\d{2}$/.test(sp.ay) ? sp.ay : current;
  let monthKey = requested;
  if (monthKey > maxMonth) monthKey = maxMonth;
  if (monthKey < oldestWithData && monthKey !== current) {
    // çok eski boş ay istenirse en eski veri ayına çek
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
    : await listReturnTracking({ monthKey, limit: 2000 });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">İade Takip</h1>
        <p className="text-sm text-muted-foreground">
          Aylık sayfalar · tarih / kimden filtre · Excel indir · sarı onay /
          yeşil tamam
        </p>
      </div>
      <ReturnTrackingView
        rows={rows}
        months={months}
        monthKey={monthKey}
        maxMonth={maxMonth}
        tableMissing={tableMissing || monthsResult.tableMissing}
        loadError={error ?? monthsResult.error}
      />
    </div>
  );
}
