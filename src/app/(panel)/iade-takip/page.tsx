import { listReturnTracking } from "@/lib/returns";
import { ReturnTrackingView } from "@/components/returns/return-tracking-view";

export default async function IadeTakipPage() {
  const { rows, tableMissing, error } = await listReturnTracking(500);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">İade Takip</h1>
        <p className="text-sm text-muted-foreground">
          Günlük iade özeti · güne tıklayınca kalem detayı · sarı onay / yeşil
          tamam
        </p>
      </div>
      <ReturnTrackingView
        rows={rows}
        tableMissing={tableMissing}
        loadError={error}
      />
    </div>
  );
}
