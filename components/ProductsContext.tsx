"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { collection, onSnapshot } from "firebase/firestore";
import {
  MENU_ITEMS,
  type MenuCategoryId,
  type MenuItem,
  type MenuItemOption,
} from "@/data/menu";
import { db } from "@/lib/firebase";

const VALID_CATEGORIES = new Set<MenuCategoryId>([
  "tacos",
  "combos",
  "sides",
  "drinks",
  "desserts",
]);

interface ProductsContextValue {
  products: MenuItem[];
  overrideIds: Set<string>;
  getProductById: (id: string) => MenuItem | undefined;
}

const ProductsContext = createContext<ProductsContextValue | null>(null);

function parseFirestoreProduct(
  id: string,
  data: Record<string, unknown>,
  fallback?: MenuItem
): MenuItem {
  const rawCategory = String(data.category ?? fallback?.category ?? "tacos");
  const category: MenuCategoryId = VALID_CATEGORIES.has(
    rawCategory as MenuCategoryId
  )
    ? (rawCategory as MenuCategoryId)
    : (fallback?.category ?? "tacos");

  const rawOptions = Array.isArray(data.options)
    ? (data.options as Array<Record<string, unknown>>)
        .filter(
          (o) =>
            typeof o?.label === "string" &&
            o.label.trim().length > 0 &&
            typeof o?.price === "number" &&
            o.price > 0
        )
        .map(
          (o): MenuItemOption => ({
            label: String(o.label).trim(),
            price: Number(o.price),
          })
        )
    : undefined;

  return {
    id,
    sku:
      typeof data.sku === "string" && data.sku.trim()
        ? data.sku.trim()
        : (fallback?.sku ?? `TQ-${id.toUpperCase().slice(0, 8)}`),
    name:
      typeof data.name === "string" && data.name.trim()
        ? data.name.trim()
        : (fallback?.name ?? id),
    category,
    price:
      typeof data.price === "number" && data.price > 0
        ? data.price
        : (fallback?.price ?? 0),
    description:
      typeof data.description === "string"
        ? data.description
        : (fallback?.description ?? ""),
    image:
      typeof data.image === "string" && data.image.trim()
        ? data.image.trim()
        : (fallback?.image ?? "/products/tres-tacos.webp"),
    badge:
      typeof data.badge === "string" && data.badge.trim()
        ? data.badge.trim()
        : undefined,
    featured:
      typeof data.featured === "boolean"
        ? data.featured
        : Boolean(fallback?.featured),
    spicy:
      typeof data.spicy === "boolean" ? data.spicy : Boolean(fallback?.spicy),
    popular:
      typeof data.popular === "boolean"
        ? data.popular
        : Boolean(fallback?.popular),
    optionGroupLabel:
      typeof data.optionGroupLabel === "string" && data.optionGroupLabel.trim()
        ? data.optionGroupLabel.trim()
        : undefined,
    options: rawOptions && rawOptions.length > 0 ? rawOptions : undefined,
  };
}

export function ProductsProvider({ children }: { children: ReactNode }) {
  const [overrides, setOverrides] = useState<Record<string, MenuItem>>({});

  useEffect(() => {
    if (!db) return;

    const unsub = onSnapshot(
      collection(db, "products"),
      (snapshot) => {
        const nextOverrides: Record<string, MenuItem> = {};
        const defaultsMap = new Map(MENU_ITEMS.map((item) => [item.id, item]));

        for (const docSnap of snapshot.docs) {
          const fallback = defaultsMap.get(docSnap.id);
          nextOverrides[docSnap.id] = parseFirestoreProduct(
            docSnap.id,
            docSnap.data() as Record<string, unknown>,
            fallback
          );
        }
        setOverrides(nextOverrides);
      },
      () => {
        // Fall back seamlessly to static MENU_ITEMS if offline or rules not yet deployed
      }
    );

    return () => unsub();
  }, []);

  const products = useMemo(() => {
    const baseMerged = MENU_ITEMS.map((item) => overrides[item.id] ?? item);
    const baseIds = new Set(MENU_ITEMS.map((item) => item.id));
    const extraProducts = Object.values(overrides).filter(
      (item) => !baseIds.has(item.id)
    );
    return [...baseMerged, ...extraProducts];
  }, [overrides]);

  const overrideIds = useMemo(() => new Set(Object.keys(overrides)), [overrides]);

  const value = useMemo<ProductsContextValue>(
    () => ({
      products,
      overrideIds,
      getProductById: (id: string) => products.find((p) => p.id === id),
    }),
    [products, overrideIds]
  );

  return (
    <ProductsContext.Provider value={value}>
      {children}
    </ProductsContext.Provider>
  );
}

export function useProducts(): ProductsContextValue {
  const ctx = useContext(ProductsContext);
  if (!ctx) {
    throw new Error("useProducts must be used within a ProductsProvider");
  }
  return ctx;
}
