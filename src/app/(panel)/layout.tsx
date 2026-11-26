import { redirect } from "next/navigation";
import { canAccessPanel, getCurrentProfile } from "@/lib/auth";
import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { CartProvider } from "@/lib/cart";
import { CartDrawer } from "@/components/cart/cart-drawer";

export default async function PanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let profile = null;
  try {
    profile = await getCurrentProfile();
  } catch {
    redirect("/giris");
  }

  if (!profile) redirect("/giris");
  if (!canAccessPanel(profile)) redirect("/onay-bekleniyor");

  return (
    <CartProvider>
      <div className="flex min-h-screen bg-[var(--melaris-canvas)]">
        <div className="hidden md:block">
          <div className="sticky top-0 h-screen">
            <AppSidebar profile={profile} />
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <AppHeader profile={profile} />
          <main className="flex-1 p-4 md:p-6">{children}</main>
        </div>
      </div>
      <CartDrawer />
    </CartProvider>
  );
}
