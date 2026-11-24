import { redirect } from "next/navigation";
import { canAccessPanel, getCurrentProfile } from "@/lib/auth";
import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";

export default async function PanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/giris");
  if (!canAccessPanel(profile)) redirect("/onay-bekleniyor");

  return (
    <div className="flex min-h-screen bg-[var(--melaris-canvas)]">
      <div className="hidden md:block">
        <AppSidebar profile={profile} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader profile={profile} />
        <main className="flex-1 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
