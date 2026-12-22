"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { MenuItem, MenuItemOption } from "@/data/menu";

export interface CartEntry {
  key: string;
  item: MenuItem;
  selectedOption?: MenuItemOption;
  displayName: string;
  unitPrice: number;
  quantity: number;
}

interface CartContextValue {
  entries: CartEntry[];
  isOpen: boolean;
  totalItems: number;
  subtotal: number;
  getQuantity: (itemId: string, optionLabel?: string) => number;
  addItem: (item: MenuItem, selectedOption?: MenuItemOption) => void;
  updateQuantity: (cartKey: string, delta: number) => void;
  removeItem: (cartKey: string) => void;
  clearCart: () => void;
  openCart: () => void;
  closeCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function buildCartKey(itemId: string, optionLabel?: string): string {
  return optionLabel ? `${itemId}::${optionLabel}` : itemId;
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [cartMap, setCartMap] = useState<Record<string, CartEntry>>({});
  const [isOpen, setIsOpen] = useState(false);

  const addItem = useCallback(
    (item: MenuItem, selectedOption?: MenuItemOption) => {
      const resolvedOption = selectedOption ?? item.options?.[0];
      const key = buildCartKey(item.id, resolvedOption?.label);
      const unitPrice = resolvedOption ? resolvedOption.price : item.price;
      const displayName = resolvedOption
        ? `${item.name} — ${resolvedOption.label}`
        : item.name;

      setCartMap((prev) => {
        const existing = prev[key];
        return {
          ...prev,
          [key]: {
            key,
            item,
            selectedOption: resolvedOption,
            displayName,
            unitPrice,
            quantity: existing ? existing.quantity + 1 : 1,
          },
        };
      });
      setIsOpen(true);
    },
    []
  );

  const updateQuantity = useCallback((cartKey: string, delta: number) => {
    setCartMap((prev) => {
      const existing = prev[cartKey];
      if (!existing) return prev;
      const nextQty = existing.quantity + delta;
      if (nextQty <= 0) {
        const rest = { ...prev };
        delete rest[cartKey];
        return rest;
      }
      return {
        ...prev,
        [cartKey]: { ...existing, quantity: nextQty },
      };
    });
  }, []);

  const removeItem = useCallback((cartKey: string) => {
    setCartMap((prev) => {
      if (!prev[cartKey]) return prev;
      const rest = { ...prev };
      delete rest[cartKey];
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
        (sum, entry) => sum + entry.unitPrice * entry.quantity,
        0
      ),
    [entries]
  );

  const getQuantity = useCallback(
    (itemId: string, optionLabel?: string) => {
      const key = buildCartKey(itemId, optionLabel);
      return cartMap[key]?.quantity ?? 0;
    },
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
