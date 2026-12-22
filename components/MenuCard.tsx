import Image from "next/image";
import Link from "next/link";
import { formatPrice, type MenuItem } from "@/data/menu";

interface MenuCardProps {
  item: MenuItem;
  onAddToOrder?: (item: MenuItem) => void;
  quantityInOrder?: number;
}

export default function MenuCard({
  item,
  onAddToOrder,
  quantityInOrder = 0,
}: MenuCardProps) {
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-3xl border border-queen-rose/30 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-queen-pink/40 hover:shadow-xl hover:shadow-queen-pink/10">
      {/* Image Container */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-queen-blush">
        <Image
          src={item.image}
          alt={item.name}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          className="object-cover transition-transform duration-500 group-hover:scale-105"
        />

        {/* Top Badges */}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {item.badge && (
            <span className="rounded-full bg-queen-pink px-3 py-1 text-[11px] font-semibold text-white shadow-sm">
              {item.badge}
            </span>
          )}
          {item.spicy && (
            <span className="rounded-full bg-queen-dark/85 px-2.5 py-1 text-[11px] font-semibold text-queen-gold backdrop-blur-sm">
              Spicy
            </span>
          )}
        </div>

        {/* Price Pill */}
        <div className="absolute bottom-3 right-3 rounded-full bg-white/95 px-3.5 py-1 font-display text-sm font-bold text-queen-dark shadow-md backdrop-blur-sm">
          {formatPrice(item.price)}
        </div>
      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col p-5">
        <h3 className="font-display text-lg font-bold text-queen-dark transition-colors group-hover:text-queen-pink">
          {item.name}
        </h3>
        <p className="mt-2 flex-1 text-sm leading-relaxed text-queen-muted">
          {item.description}
        </p>

        {/* Action Button */}
        <div className="mt-5 flex items-center justify-between gap-3 pt-2">
          {onAddToOrder ? (
            <button
              type="button"
              onClick={() => onAddToOrder(item)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-none bg-queen-blush px-5 py-2.5 text-sm font-semibold text-queen-pink-dark transition-all hover:bg-queen-pink hover:text-white active:scale-[0.98]"
            >
              <span>
                {quantityInOrder > 0 ? `Add Another (${quantityInOrder})` : "Add to Order"}
              </span>
              <span aria-hidden="true">+</span>
            </button>
          ) : (
            <Link
              href={`/menu?category=${item.category}`}
              className="inline-flex w-full items-center justify-center gap-2 rounded-none bg-queen-blush px-5 py-2.5 text-sm font-semibold text-queen-pink-dark transition-all hover:bg-queen-pink hover:text-white"
            >
              <span>Order on Menu</span>
              <span aria-hidden="true">→</span>
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
