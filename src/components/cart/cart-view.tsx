"use client";

import { useEffect } from "react";
import { useCart } from "@/lib/cart";

/** Geriye dönük: sepet içeriği artık CartDrawer'da. */
export function CartView() {
  const { openCart } = useCart();
  useEffect(() => {
    openCart();
  }, [openCart]);
  return null;
}
