import Image from "next/image";
import Link from "next/link";
import { MENU_CATEGORIES } from "@/data/menu";

export default function CategoryCards() {
  return (
    <section
      aria-label="Menu Categories"
      className="border-y border-queen-rose/25 bg-white py-10"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {MENU_CATEGORIES.map((category) => (
            <Link
              key={category.id}
              href={`/menu?category=${category.id}`}
              className="group flex items-center gap-3.5 rounded-none border border-queen-rose/30 bg-queen-blush/40 p-4 transition-all hover:-translate-y-0.5 hover:border-queen-pink/50 hover:bg-queen-blush hover:shadow-md"
            >
              <Image
                src={category.icon}
                alt={category.name}
                width={48}
                height={48}
                className="h-12 w-12 shrink-0 object-contain transition-transform duration-300 group-hover:scale-110"
              />
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-bold text-queen-dark group-hover:text-queen-pink">
                  {category.name}
                </p>
                <p className="text-xs text-queen-muted">Browse →</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
