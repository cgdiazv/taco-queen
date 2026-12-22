"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import MenuCard from "@/components/MenuCard";
import {
  formatPrice,
  MENU_CATEGORIES,
  MENU_ITEMS,
  type MenuCategoryId,
  type MenuItem,
} from "@/data/menu";

type FilterValue = "all" | MenuCategoryId;

interface OrderEntry {
  item: MenuItem;
  quantity: number;
}

const VALID_CATEGORIES = new Set<string>(MENU_CATEGORIES.map((c) => c.id));

export default function MenuCatalog() {
  const searchParams = useSearchParams();
  const initialParam = searchParams.get("category");
  const initialCategory: FilterValue =
    initialParam && VALID_CATEGORIES.has(initialParam)
      ? (initialParam as MenuCategoryId)
      : "all";

  const [selectedCategory, setSelectedCategory] = useState<FilterValue>(initialCategory);
  const [searchQuery, setSearchQuery] = useState("");
  const [orderMap, setOrderMap] = useState<Record<string, OrderEntry>>({});
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [orderStatus, setOrderStatus] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return MENU_ITEMS.filter((item) => {
      const matchesCategory =
        selectedCategory === "all" || item.category === selectedCategory;
      const matchesQuery =
        !query ||
        item.name.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query);
      return matchesCategory && matchesQuery;
    });
  }, [selectedCategory, searchQuery]);

  const orderEntries = useMemo(() => Object.values(orderMap), [orderMap]);
  const totalItems = useMemo(
    () => orderEntries.reduce((sum, entry) => sum + entry.quantity, 0),
    [orderEntries]
  );
  const orderTotal = useMemo(
    () => orderEntries.reduce((sum, entry) => sum + entry.item.price * entry.quantity, 0),
    [orderEntries]
  );

  function handleAddToOrder(item: MenuItem) {
    setOrderStatus(null);
    setOrderMap((prev) => {
      const existing = prev[item.id];
      return {
        ...prev,
        [item.id]: {
          item,
          quantity: existing ? existing.quantity + 1 : 1,
        },
      };
    });
  }

  function handleUpdateQuantity(itemId: string, delta: number) {
    setOrderMap((prev) => {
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
  }

  async function handleOrderSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (orderEntries.length === 0) return;

    setSubmitting(true);
    setOrderStatus(null);

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "order",
          name: customerName,
          phone: customerPhone,
          notes,
          items: orderEntries.map(({ item, quantity }) => ({
            id: item.id,
            name: item.name,
            quantity,
            price: item.price,
          })),
          total: Number(orderTotal.toFixed(2)),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Could not submit your order request.");
      }

      setOrderStatus({
        type: "success",
        message: data.message || "Order request received! We'll text you when it's ready.",
      });
      setOrderMap({});
      setCustomerName("");
      setCustomerPhone("");
      setNotes("");
    } catch (err) {
      setOrderStatus({
        type: "error",
        message: err instanceof Error ? err.message : "Something went wrong. Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  const visibleCategories =
    selectedCategory === "all"
      ? MENU_CATEGORIES
      : MENU_CATEGORIES.filter((cat) => cat.id === selectedCategory);

  return (
    <div className="space-y-12">
      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-5 rounded-3xl border border-queen-rose/35 bg-white p-4 shadow-sm sm:p-6 lg:flex-row lg:items-center lg:justify-between">
        {/* Category Pills */}
        <div
          role="tablist"
          aria-label="Menu categories"
          className="flex flex-wrap items-center gap-2.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === "all"}
            onClick={() => setSelectedCategory("all")}
            className={`rounded-none px-5 py-2.5 text-sm font-semibold transition-all ${
              selectedCategory === "all"
                ? "bg-queen-pink text-white shadow-md shadow-queen-pink/25"
                : "bg-queen-blush text-queen-dark hover:bg-queen-rose/40"
            }`}
          >
            All Items ({MENU_ITEMS.length})
          </button>

          {MENU_CATEGORIES.map((category) => {
            const isSelected = selectedCategory === category.id;
            return (
              <button
                key={category.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedCategory(category.id)}
                className={`inline-flex items-center gap-2 rounded-none px-4 py-2 text-sm font-semibold transition-all ${
                  isSelected
                    ? "bg-queen-pink text-white shadow-md shadow-queen-pink/25"
                    : "bg-queen-blush text-queen-dark hover:bg-queen-rose/40"
                }`}
              >
                <span className="relative h-6 w-6 overflow-hidden rounded-full bg-white/90">
                  <Image
                    src={category.icon}
                    alt=""
                    fill
                    sizes="24px"
                    className="object-contain p-0.5"
                  />
                </span>
                <span>{category.name}</span>
              </button>
            );
          })}
        </div>

        {/* Search Input */}
        <div className="relative w-full lg:w-72">
          <label htmlFor="menu-search" className="sr-only">
            Search menu items
          </label>
          <input
            id="menu-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tacos, horchata, fries..."
            className="w-full rounded-full border border-queen-rose/50 bg-queen-blush/40 py-2.5 pl-4 pr-10 text-sm text-queen-dark placeholder:text-queen-muted/70 focus:border-queen-pink focus:bg-white focus:outline-none focus:ring-2 focus:ring-queen-pink/20"
          />
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-queen-muted"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
        </div>
      </div>

      {/* Category Sections */}
      {filteredItems.length === 0 ? (
        <div className="rounded-3xl border border-queen-rose/30 bg-white px-6 py-16 text-center">
          <p className="font-display text-xl font-bold text-queen-dark">
            No dishes match &ldquo;{searchQuery}&rdquo;
          </p>
          <p className="mt-2 text-sm text-queen-muted">
            Try another keyword or explore all categories.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory("all");
              setSearchQuery("");
            }}
            className="mt-5 rounded-none bg-queen-pink px-6 py-2.5 text-sm font-semibold text-white hover:bg-queen-pink-dark"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="space-y-16">
          {visibleCategories.map((category) => {
            const categoryItems = filteredItems.filter(
              (item) => item.category === category.id
            );
            if (categoryItems.length === 0) return null;

            return (
              <section key={category.id} aria-labelledby={`cat-${category.id}`}>
                <div className="mb-7 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <h2
                      id={`cat-${category.id}`}
                      className="font-display text-2xl font-extrabold text-queen-dark sm:text-3xl"
                    >
                      {category.name}
                    </h2>
                    <p className="mt-1 text-sm text-queen-muted">{category.subtitle}</p>
                  </div>
                  <span className="inline-flex w-fit rounded-full bg-queen-gold-light px-3.5 py-1 text-xs font-semibold text-queen-gold">
                    {categoryItems.length}{" "}
                    {categoryItems.length === 1 ? "item" : "items"}
                  </span>
                </div>

                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {categoryItems.map((item) => (
                    <MenuCard
                      key={item.id}
                      item={item}
                      onAddToOrder={handleAddToOrder}
                      quantityInOrder={orderMap[item.id]?.quantity ?? 0}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Pickup Order Request Section */}
      <section
        id="order"
        className="scroll-mt-24 rounded-[2rem] border border-queen-pink/25 bg-gradient-to-br from-queen-blush via-white to-queen-gold-light/50 p-6 shadow-md sm:p-8 lg:p-10"
      >
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <span className="inline-block rounded-full bg-queen-pink/15 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-queen-pink-dark">
              Quick Pickup Request
            </span>
            <h2 className="mt-3 font-display text-2xl font-extrabold text-queen-dark sm:text-3xl">
              Your Taco Queen Order Tray
            </h2>
            <p className="mt-2 text-sm text-queen-muted">
              Tap &ldquo;Add to Order&rdquo; on any dish above to build your pickup
              bag, then send your request directly to our kitchen.
            </p>

            {orderEntries.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-dashed border-queen-rose bg-white/80 p-6 text-center text-sm text-queen-muted">
                Your tray is empty. Start adding tacos, combos, or a cold Pink Horchata!
              </div>
            ) : (
              <ul className="mt-6 space-y-3">
                {orderEntries.map(({ item, quantity }) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-4 rounded-2xl border border-queen-rose/30 bg-white px-4 py-3 shadow-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-bold text-queen-dark">
                        {item.name}
                      </p>
                      <p className="text-xs text-queen-muted">
                        {formatPrice(item.price)} each
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleUpdateQuantity(item.id, -1)}
                        aria-label={`Remove one ${item.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-none border border-queen-rose/60 text-sm font-bold text-queen-dark hover:border-queen-pink hover:text-queen-pink"
                      >
                        −
                      </button>
                      <span className="w-6 text-center text-sm font-semibold text-queen-dark">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleUpdateQuantity(item.id, 1)}
                        aria-label={`Add one more ${item.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-none bg-queen-pink text-sm font-bold text-white hover:bg-queen-pink-dark"
                      >
                        +
                      </button>
                    </div>
                  </li>
                ))}
                <li className="flex items-center justify-between border-t border-queen-rose/40 pt-3 font-display text-base font-extrabold text-queen-dark">
                  <span>Estimated Total ({totalItems} items)</span>
                  <span className="text-queen-pink">{formatPrice(orderTotal)}</span>
                </li>
              </ul>
            )}
          </div>

          {/* Contact & Submit Form */}
          <form onSubmit={handleOrderSubmit} className="space-y-4 lg:col-span-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="order-name"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-queen-dark"
                >
                  Your Name
                </label>
                <input
                  id="order-name"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Maria Lopez"
                  className="w-full rounded-2xl border border-queen-rose/50 bg-white px-4 py-3 text-sm text-queen-dark focus:border-queen-pink focus:outline-none focus:ring-2 focus:ring-queen-pink/20"
                />
              </div>
              <div>
                <label
                  htmlFor="order-phone"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-queen-dark"
                >
                  Phone Number
                </label>
                <input
                  id="order-phone"
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="(214) 555-0142"
                  className="w-full rounded-2xl border border-queen-rose/50 bg-white px-4 py-3 text-sm text-queen-dark focus:border-queen-pink focus:outline-none focus:ring-2 focus:ring-queen-pink/20"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="order-notes"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-queen-dark"
              >
                Special Instructions (Optional)
              </label>
              <textarea
                id="order-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Extra salsa verde, no onion on the birria, pickup at 6:30 PM..."
                className="w-full rounded-2xl border border-queen-rose/50 bg-white px-4 py-3 text-sm text-queen-dark focus:border-queen-pink focus:outline-none focus:ring-2 focus:ring-queen-pink/20"
              />
            </div>

            {orderStatus && (
              <div
                role="status"
                className={`rounded-2xl px-4 py-3 text-sm font-medium ${
                  orderStatus.type === "success"
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                    : "bg-rose-50 text-rose-800 border border-rose-200"
                }`}
              >
                {orderStatus.message}
              </div>
            )}

            <button
              type="submit"
              disabled={orderEntries.length === 0 || submitting}
              className="w-full rounded-none bg-queen-pink px-7 py-3.5 text-sm font-semibold text-white shadow-lg shadow-queen-pink/25 transition-all hover:bg-queen-pink-dark disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting
                ? "Sending Request..."
                : orderEntries.length > 0
                  ? `Submit Pickup Request · ${formatPrice(orderTotal)}`
                  : "Add Items Above to Request Pickup"}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
