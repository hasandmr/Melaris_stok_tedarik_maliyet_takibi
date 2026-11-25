"use client";

import { ShoppingCart } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import type { Profile } from "@/types/database";
import { useCart } from "@/lib/cart";

export function AppHeader({ profile }: { profile: Profile }) {
  const { count, openCart } = useCart();

  return (
    <header className="flex h-16 items-center justify-between gap-3 border-b border-border bg-card px-4 md:px-6">
      <div className="min-w-0">
        <p className="truncate text-base font-semibold tracking-tight md:text-lg">
          Hoş Geldiniz, {profile.full_name}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          Melaris Halı ·{" "}
          {profile.role === "admin" ? "Yönetici" : "Standart kullanıcı"}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Badge variant="outline" className="hidden sm:inline-flex">
          {profile.email}
        </Badge>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="relative"
          onClick={openCart}
        >
          <ShoppingCart className="size-4" />
          Sepet
          {count > 0 && (
            <span className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-[var(--melaris-brand)] text-[10px] font-bold text-white">
              {count > 99 ? "99+" : count}
            </span>
          )}
        </Button>
        <LinkButton href="/satin-alma" size="sm" className="hidden sm:inline-flex">
          <ShoppingCart className="size-4" />
          Yeni Sipariş Ver
        </LinkButton>
      </div>
    </header>
  );
}
