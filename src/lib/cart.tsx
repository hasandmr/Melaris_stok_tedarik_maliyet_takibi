"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { normalizeCustomerName } from "@/lib/customer-name";

export type CartItem = {
  /** Benzersiz satır (aynı ürün farklı müşteri = ayrı satır) */
  lineId: string;
  productId: string;
  name: string;
  supplierId: string;
  supplierName: string;
  unitPrice: number;
  areaM2: number | null;
  quantity: number;
  /** Kim adına sipariş — ad soyad tek alan */
  customerName: string;
};

type CartContextValue = {
  items: CartItem[];
  count: number;
  total: number;
  open: boolean;
  setOpen: (open: boolean) => void;
  openCart: () => void;
  addItem: (
    item: Omit<CartItem, "quantity" | "lineId"> & { lineId?: string },
    qty?: number,
  ) => void;
  setQty: (lineId: string, quantity: number) => void;
  setCustomerName: (lineId: string, customerName: string) => void;
  removeItem: (lineId: string) => void;
  clear: () => void;
  qtyOf: (productId: string, customerName?: string) => number;
  findLine: (productId: string, customerName: string) => CartItem | undefined;
};

const CartContext = createContext<CartContextValue | null>(null);
const STORAGE_KEY = "melaris-cart-v2";

function newLineId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `line-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function mergeKey(productId: string, customerName: string) {
  return `${productId}::${normalizeCustomerName(customerName).toLocaleLowerCase("tr")}`;
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CartItem[];
        setItems(
          Array.isArray(parsed)
            ? parsed.map((p) => ({
                ...p,
                lineId: p.lineId || newLineId(),
                customerName: normalizeCustomerName(p.customerName ?? ""),
              }))
            : [],
        );
      }
    } catch {
      /* ignore */
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [items, ready]);

  const addItem = useCallback(
    (
      item: Omit<CartItem, "quantity" | "lineId"> & { lineId?: string },
      qty = 1,
    ) => {
      const customerName = normalizeCustomerName(item.customerName);
      const key = mergeKey(item.productId, customerName);
      setItems((prev) => {
        const existing = prev.find(
          (p) => mergeKey(p.productId, p.customerName) === key,
        );
        if (existing) {
          return prev.map((p) =>
            p.lineId === existing.lineId
              ? { ...p, quantity: p.quantity + qty, customerName }
              : p,
          );
        }
        return [
          ...prev,
          {
            ...item,
            lineId: item.lineId || newLineId(),
            customerName,
            quantity: qty,
          },
        ];
      });
    },
    [],
  );

  const setQty = useCallback((lineId: string, quantity: number) => {
    setItems((prev) => {
      if (quantity <= 0) return prev.filter((p) => p.lineId !== lineId);
      return prev.map((p) => (p.lineId === lineId ? { ...p, quantity } : p));
    });
  }, []);

  const setCustomerName = useCallback((lineId: string, customerName: string) => {
    const next = normalizeCustomerName(customerName);
    setItems((prev) => {
      const target = prev.find((p) => p.lineId === lineId);
      if (!target) return prev;
      const key = mergeKey(target.productId, next);
      const other = prev.find(
        (p) => p.lineId !== lineId && mergeKey(p.productId, p.customerName) === key,
      );
      if (other) {
        // Aynı ürün + aynı isim → birleştir
        return prev
          .filter((p) => p.lineId !== lineId)
          .map((p) =>
            p.lineId === other.lineId
              ? {
                  ...p,
                  quantity: p.quantity + target.quantity,
                  customerName: next,
                }
              : p,
          );
      }
      return prev.map((p) =>
        p.lineId === lineId ? { ...p, customerName: next } : p,
      );
    });
  }, []);

  const removeItem = useCallback((lineId: string) => {
    setItems((prev) => prev.filter((p) => p.lineId !== lineId));
  }, []);

  const clear = useCallback(() => setItems([]), []);
  const openCart = useCallback(() => setOpen(true), []);

  const findLine = useCallback(
    (productId: string, customerName: string) => {
      const key = mergeKey(productId, customerName);
      return items.find((i) => mergeKey(i.productId, i.customerName) === key);
    },
    [items],
  );

  const qtyOf = useCallback(
    (productId: string, customerName?: string) => {
      if (customerName !== undefined) {
        return findLine(productId, customerName)?.quantity ?? 0;
      }
      return items
        .filter((i) => i.productId === productId)
        .reduce((s, i) => s + i.quantity, 0);
    },
    [items, findLine],
  );

  const value = useMemo(() => {
    const count = items.reduce((s, i) => s + i.quantity, 0);
    const total = items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
    return {
      items,
      count,
      total,
      open,
      setOpen,
      openCart,
      addItem,
      setQty,
      setCustomerName,
      removeItem,
      clear,
      qtyOf,
      findLine,
    };
  }, [
    items,
    open,
    addItem,
    setQty,
    setCustomerName,
    removeItem,
    clear,
    openCart,
    qtyOf,
    findLine,
  ]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    return {
      items: [],
      count: 0,
      total: 0,
      open: false,
      setOpen: () => {},
      openCart: () => {},
      addItem: () => {},
      setQty: () => {},
      setCustomerName: () => {},
      removeItem: () => {},
      clear: () => {},
      qtyOf: () => 0,
      findLine: () => undefined,
    } as CartContextValue;
  }
  return ctx;
}
