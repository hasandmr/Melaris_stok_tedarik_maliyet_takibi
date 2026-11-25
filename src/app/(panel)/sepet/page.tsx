"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "@/lib/cart";

/** Eski /sepet linkleri sağ paneli açar. */
export default function SepetPage() {
  const router = useRouter();
  const { openCart } = useCart();

  useEffect(() => {
    openCart();
    router.replace("/satin-alma");
  }, [openCart, router]);

  return (
    <p className="text-sm text-muted-foreground">Sepet açılıyor…</p>
  );
}