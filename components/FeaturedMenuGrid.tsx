"use client";

import MenuCard from "@/components/MenuCard";
import { useProducts } from "@/components/ProductsContext";

export default function FeaturedMenuGrid() {
  const { products } = useProducts();
  const featuredItems = products.filter((item) => item.featured);

  return (
    <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {featuredItems.map((item) => (
        <MenuCard key={item.id} item={item} />
      ))}
    </div>
  );
}
