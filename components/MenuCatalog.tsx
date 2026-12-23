"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import MenuCard from "@/components/MenuCard";
import { useProducts } from "@/components/ProductsContext";
import { MENU_CATEGORIES, type MenuCategoryId } from "@/data/menu";

type FilterValue = "all" | MenuCategoryId;

const VALID_CATEGORIES = new Set<string>(MENU_CATEGORIES.map((c) => c.id));

export default function MenuCatalog() {
  const { products } = useProducts();
  const searchParams = useSearchParams();
  const initialParam = searchParams.get("category");
  const initialCategory: FilterValue =
    initialParam && VALID_CATEGORIES.has(initialParam)
      ? (initialParam as MenuCategoryId)
      : "all";

  const [selectedCategory, setSelectedCategory] =
    useState<FilterValue>(initialCategory);
  const [searchQuery, setSearchQuery] = useState("");

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return products.filter((item) => {
      const matchesCategory =
        selectedCategory === "all" || item.category === selectedCategory;
      const matchesQuery =
        !query ||
        item.name.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query);
      return matchesCategory && matchesQuery;
    });
  }, [products, selectedCategory, searchQuery]);

  const visibleCategories =
    selectedCategory === "all"
      ? MENU_CATEGORIES
      : MENU_CATEGORIES.filter((cat) => cat.id === selectedCategory);

  return (
    <div className="space-y-12">
      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-5 rounded-none border border-queen-rose/35 bg-white p-4 shadow-sm sm:p-6 lg:flex-row lg:items-center lg:justify-between">
        {/* Category Tabs */}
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
            All Items ({products.length})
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
                <span className="relative h-6 w-6 overflow-hidden rounded-none bg-white/90">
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
            className="w-full rounded-none border border-queen-rose/50 bg-queen-blush/40 py-2.5 pl-4 pr-10 text-base text-queen-dark placeholder:text-queen-muted/70 focus:border-queen-pink focus:bg-white focus:outline-none focus:ring-2 focus:ring-queen-pink/20 sm:text-sm"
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
        <div className="rounded-none border border-queen-rose/30 bg-white px-6 py-16 text-center">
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
            className="mt-5 w-full rounded-none bg-queen-pink px-6 py-2.5 text-sm font-semibold text-white hover:bg-queen-pink-dark sm:w-auto"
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
                    <p className="mt-1 text-sm text-queen-muted">
                      {category.subtitle}
                    </p>
                  </div>
                  <span className="inline-flex w-fit rounded-none bg-queen-gold-light px-3.5 py-1 text-xs font-semibold text-queen-gold">
                    {categoryItems.length}{" "}
                    {categoryItems.length === 1 ? "item" : "items"}
                  </span>
                </div>

                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {categoryItems.map((item) => (
                    <MenuCard key={item.id} item={item} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
