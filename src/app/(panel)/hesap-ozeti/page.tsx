import { getCurrentProfile, isAdmin } from "@/lib/auth";
import { getPanelDashboardStats } from "@/lib/panel-stats";
import { listActivePurchaseMovements } from "@/lib/stock-queries";
import { HesapOzetiView } from "@/components/hesap/hesap-ozeti-view";

export default async function HesapOzetiPage() {
  const [profile, stats, movements] = await Promise.all([
    getCurrentProfile(),
    getPanelDashboardStats(),
    listActivePurchaseMovements(3000),
  ]);

  return (
    <HesapOzetiView
      stats={stats}
      movements={movements}
      isAdminUser={isAdmin(profile)}
    />
  );
}
