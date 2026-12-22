"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { MenuItem } from "@/data/menu";

export interface CartEntry {
  item: MenuItem;
  quantity: number;
}

interface CartContextValue {
  entries: CartEntry[];
  isOpen: boolean;
  totalItems: number;
  subtotal: number;
  getQuantity: (itemId: string) => number;
  addItem: (item: MenuItem) => void;
  updateQuantity: (itemId: string, delta: number) => void;
  removeItem: (itemId: string) => void;
  clearCart: () => void;
  openCart: () => void;
  closeCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [cartMap, setCartMap] = useState<Record<string, CartEntry>>({});
  const [isOpen, setIsOpen] = useState(false);

  const addItem = useCallback((item: MenuItem) => {
    setCartMap((prev) => {
      const existing = prev[item.id];
      return {
        ...prev,
        [item.id]: {
          item,
          quantity: existing ? existing.quantity + 1 : 1,
        },
      };
    });
    setIsOpen(true);
  }, []);

  const updateQuantity = useCallback((itemId: string, delta: number) => {
    setCartMap((prev) => {
      const existing = prev[itemId];
      if (!existing) return prev;
      const nextQty = existing.quantity + delta;
      if (nextQty <= 0) {
        const rest = { ...prev };
        delete rest[itemId];
        return rest;
      }
      return {
        ...prev,
        [itemId]: { ...existing, quantity: nextQty },
      };
    });
  }, []);

  const removeItem = useCallback((itemId: string) => {
    setCartMap((prev) => {
      if (!prev[itemId]) return prev;
      const rest = { ...prev };
      delete rest[itemId];
      return rest;
    });
  }, []);

  const clearCart = useCallback(() => {
    setCartMap({});
  }, []);

  const openCart = useCallback(() => setIsOpen(true), []);
  const closeCart = useCallback(() => setIsOpen(false), []);

  const entries = useMemo(() => Object.values(cartMap), [cartMap]);

  const totalItems = useMemo(
    () => entries.reduce((sum, entry) => sum + entry.quantity, 0),
    [entries]
  );

  const subtotal = useMemo(
    () =>
      entries.reduce(
        (sum, entry) => sum + entry.item.price * entry.quantity,
        0
      ),
    [entries]
  );

  const getQuantity = useCallback(
    (itemId: string) => cartMap[itemId]?.quantity ?? 0,
    [cartMap]
  );

  const value = useMemo<CartContextValue>(
    () => ({
      entries,
      isOpen,
      totalItems,
      subtotal,
      getQuantity,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
      openCart,
      closeCart,
    }),
    [
      entries,
      isOpen,
      totalItems,
      subtotal,
      getQuantity,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
      openCart,
      closeCart,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return ctx;
}
