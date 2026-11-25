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
  const requested =
    sp.ay && /^\d{4}-\d{2}$/.test(sp.ay) ? sp.ay : current;
  // Gelecek aya izin verme
  const monthKey = requested > current ? current : requested;

  const oldest = monthsResult.months.at(-1) ?? current;
  const months: string[] = [];
  for (let key = current; key >= oldest; key = shiftMonthKey(key, -1)) {
    months.push(key);
    if (key === oldest) break;
    // güvenlik: en fazla 60 ay geri
    if (months.length > 60) break;
  }
  if (!months.includes(monthKey) && monthKey <= current) {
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
          Aylık sayfalar · güne tıklayınca kalem detayı · sarı onay / yeşil tamam
        </p>
      </div>
      <ReturnTrackingView
        rows={rows}
        months={months}
        monthKey={monthKey}
        tableMissing={tableMissing || monthsResult.tableMissing}
        loadError={error ?? monthsResult.error}
      />
    </div>
  );
}
