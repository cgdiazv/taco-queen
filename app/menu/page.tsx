import { Suspense } from "react";
import type { Metadata } from "next";
import MenuCatalog from "@/components/MenuCatalog";

export const metadata: Metadata = {
  title: "Full Menu",
  description:
    "Explore the complete Taco Queen menu by category — signature pink street tacos, quesabirria, burritos, quesadillas, tortas, elote, Pink Horchata, and homemade Mexican desserts.",
};

function MenuCatalogFallback() {
  return (
    <div className="space-y-8">
      <div className="h-20 animate-pulse rounded-3xl bg-queen-blush" />
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            key={index}
            className="h-96 animate-pulse rounded-3xl bg-queen-blush/70"
          />
        ))}
      </div>
    </div>
  );
}

export default function MenuPage() {
  return (
    <div className="bg-background pb-20">
      {/* Page Header Banner */}
      <section className="relative overflow-hidden border-b border-queen-rose/30 bg-gradient-to-r from-queen-blush via-white to-queen-gold-light/60 py-14 sm:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-queen-pink/15 blur-3xl"
        />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <span className="inline-block rounded-full bg-white px-4 py-1 text-xs font-bold uppercase tracking-wider text-queen-pink-dark shadow-xs">
            Taco Queen Kitchen
          </span>
          <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight text-queen-dark sm:text-5xl">
            Our Full Menu
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-queen-muted sm:text-base">
            Made fresh to order every single day — from our signature pink corn
            tortilla tacos and crispy birria to loaded combos, street antojitos,
            and ice-cold Pink Horchata.
          </p>
        </div>
      </section>

      {/* Interactive Menu Catalog */}
      <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6 lg:px-8">
        <Suspense fallback={<MenuCatalogFallback />}>
          <MenuCatalog />
        </Suspense>
      </div>
    </div>
  );
}
