"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Boxes,
  ClipboardList,
  FileUp,
  LayoutDashboard,
  Package,
  ScrollText,
  Truck,
  Users,
  Warehouse,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Profile } from "@/types/database";

const nav = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/tedarikciler", label: "Tedarikçiler", icon: Truck },
  { href: "/urunler", label: "Ürünler", icon: Package },
  { href: "/stok", label: "Stok hareketleri", icon: Warehouse },
  { href: "/raporlar", label: "Raporlar", icon: ClipboardList },
];

const adminNav = [
  { href: "/ice-aktar", label: "Excel içe aktar", icon: FileUp },
  { href: "/kullanicilar", label: "Kullanıcılar", icon: Users },
  { href: "/denetim", label: "Denetim kayıtları", icon: ScrollText },
];

export function AppSidebar({ profile }: { profile: Profile }) {
  const pathname = usePathname();
  const items =
    profile.role === "admin" ? [...nav, ...adminNav] : nav;

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-border bg-sidebar text-sidebar-foreground">
      <div className="flex h-16 items-center gap-2 border-b border-sidebar-border px-4">
        <Image
          src="/melaris-logo.png"
          alt="Melaris Halı"
          width={140}
          height={46}
          className="h-9 w-auto"
          priority
        />
      </div>
      <nav className="flex-1 space-y-1 p-3">
        {items.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors",
                active
                  ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/80 hover:bg-sidebar-accent/70",
              )}
            >
              <Icon className="size-4 shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-sidebar-border p-3 text-xs text-muted-foreground">
        <div className="flex items-center gap-2">
          <Boxes className="size-3.5" />
          Melaris stok paneli
        </div>
      </div>
    </aside>
  );
}
