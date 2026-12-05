"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  Banknote,
  ClipboardList,
  FileUp,
  KeyRound,
  LayoutDashboard,
  Package,
  PackagePlus,
  PackageMinus,
  Ruler,
  ScrollText,
  ShoppingBag,
  ShoppingCart,
  Truck,
  Users,
  Warehouse,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Profile } from "@/types/database";
import { Button } from "@/components/ui/button";
import { useCart } from "@/lib/cart";

/** Kullanıcı görünümü: sipariş / özet / rapor (para / ödeme yok) */
const userNav = [
  { href: "/dashboard", label: "Panel", icon: LayoutDashboard },
  { href: "/siparislerim", label: "Siparişlerim", icon: ShoppingBag },
  { href: "/satin-alma", label: "Satın Alma", icon: Truck },
  { href: "/hesap-ozeti", label: "Hesap Özeti", icon: Wallet },
  { href: "/iade-takip", label: "İade Takip", icon: PackageMinus },
  { href: "/stok-takibi", label: "Stok Takibi", icon: Warehouse },
  {
    href: "/ozel-ebat-stok-takibi",
    label: "Özel ebat stok takibi",
    icon: Ruler,
  },
  {
    href: "/hatali-urun-takip",
    label: "Hatalı Ürün Takip",
    icon: AlertTriangle,
  },
  { href: "/raporlar", label: "Raporlar", icon: ClipboardList },
  { href: "/sifre", label: "Şifre Değiştir", icon: KeyRound },
];

/** Yönetici: ekleme / silme / güncelleme / düzeltme / ödeme */
const adminNav = [
  { href: "/odemeler", label: "Ödemeler", icon: Banknote },
  { href: "/katalog", label: "Ürün Kataloğu", icon: Package },
  { href: "/toplu-siparis", label: "Toplu Sipariş Ekle", icon: PackagePlus },
  { href: "/siparislerim/duzenle", label: "Kayıt Düzelt", icon: ShoppingBag },
  { href: "/stok", label: "Stok hareketleri", icon: Warehouse },
  { href: "/ice-aktar", label: "Excel içe aktar", icon: FileUp },
  { href: "/kullanicilar", label: "Kullanıcılar", icon: Users },
  { href: "/denetim", label: "Denetim", icon: ScrollText },
];

function NavLink({
  href,
  label,
  icon: Icon,
  active,
}: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm transition-colors",
        active
          ? "bg-[var(--melaris-brand)] font-medium text-white"
          : "text-sidebar-foreground/80 hover:bg-white/10 hover:text-white",
      )}
    >
      <Icon className="size-4 shrink-0" />
      {label}
    </Link>
  );
}

export function AppSidebar({ profile }: { profile: Profile }) {
  const pathname = usePathname();
  const { count, openCart } = useCart();
  const isAdminUser = profile.role === "admin";
  const isActive = (href: string) => {
    if (href === "/siparislerim") return pathname === "/siparislerim";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex flex-col gap-1 border-b border-sidebar-border px-4 py-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/melaris-logo.png"
          alt="Melaris Halı"
          width={150}
          height={48}
          className="h-10 w-auto brightness-110"
        />
        <p className="text-[10px] font-medium tracking-wide text-sidebar-foreground/60 uppercase">
          {isAdminUser ? "Yönetici paneli" : "Kullanıcı paneli"}
        </p>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        {userNav.map((item) => (
          <NavLink
            key={item.href}
            {...item}
            active={isActive(item.href)}
          />
        ))}
        {isAdminUser && (
          <div className="my-3 border-t border-sidebar-border pt-3">
            <p className="mb-1 px-3 text-[10px] font-medium tracking-wide text-sidebar-foreground/50 uppercase">
              Yönetim
            </p>
            {adminNav.map((item) => (
              <NavLink
                key={item.href}
                {...item}
                active={
                  item.href === "/siparislerim/duzenle"
                    ? pathname === "/siparislerim/duzenle"
                    : isActive(item.href)
                }
              />
            ))}
          </div>
        )}
      </nav>

      <div className="border-t border-sidebar-border p-3">
        <button
          type="button"
          onClick={openCart}
          className="mb-2 flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm text-sidebar-foreground/80 hover:bg-white/10"
        >
          <ShoppingCart className="size-4" />
          Sepetim
          {count > 0 && (
            <span className="ml-auto rounded-full bg-[var(--melaris-brand)] px-2 py-0.5 text-[10px] font-bold text-white">
              {count}
            </span>
          )}
        </button>
        <form action="/api/clear-session" method="post">
          <Button
            type="submit"
            variant="ghost"
            className="w-full justify-start text-sidebar-foreground/70 hover:bg-white/10 hover:text-white"
          >
            Çıkış Yap
          </Button>
        </form>
      </div>
    </aside>
  );
}
