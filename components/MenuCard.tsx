"use client";

import { useState } from "react";
import Image from "next/image";
import { useCart } from "@/components/CartContext";
import { formatPrice, type MenuItem, type MenuItemOption } from "@/data/menu";

interface MenuCardProps {
  item: MenuItem;
}

export default function MenuCard({ item }: MenuCardProps) {
  const { addItem, getQuantity } = useCart();
  const [selectedOption, setSelectedOption] = useState<
    MenuItemOption | undefined
  >(() => item.options?.[0]);

  const activePrice = selectedOption ? selectedOption.price : item.price;
  const quantityInCart = getQuantity(item.id, selectedOption?.label);

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-none border border-queen-rose/30 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-queen-pink/40 hover:shadow-xl hover:shadow-queen-pink/10">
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
            <span className="rounded-none bg-queen-pink px-3 py-1 text-[11px] font-semibold text-white shadow-sm">
              {item.badge}
            </span>
          )}
          {item.spicy && (
            <span className="rounded-none bg-queen-dark/85 px-2.5 py-1 text-[11px] font-semibold text-queen-gold backdrop-blur-sm">
              Spicy
            </span>
          )}
        </div>

        {/* Dynamic Price Tag */}
        <div className="absolute bottom-3 right-3 rounded-none bg-white/95 px-3.5 py-1 font-display text-sm font-bold text-queen-dark shadow-md backdrop-blur-sm">
          {formatPrice(activePrice)}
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

        {/* Meat / Option Selector */}
        {item.options && item.options.length > 0 && (
          <div className="mt-4 border-t border-queen-rose/25 pt-4">
            <p className="mb-2 font-display text-[11px] font-bold uppercase tracking-wider text-queen-dark">
              {item.optionGroupLabel ?? "Select Option"}
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {item.options.map((option) => {
                const isSelected = selectedOption?.label === option.label;
                return (
                  <button
                    key={option.label}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedOption(option)}
                    className={`flex items-center justify-between rounded-none border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      isSelected
                        ? "border-queen-pink bg-queen-pink text-white"
                        : "border-queen-rose/50 bg-white text-queen-dark hover:border-queen-pink hover:text-queen-pink"
                    }`}
                  >
                    <span className="truncate">{option.label}</span>
                    <span
                      className={
                        isSelected ? "text-white/95" : "text-queen-muted"
                      }
                    >
                      ${option.price}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Action Button */}
        <div className="mt-5 flex items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={() => addItem(item, selectedOption)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-none bg-queen-blush px-5 py-2.5 text-sm font-semibold text-queen-pink-dark transition-all hover:bg-queen-pink hover:text-white active:scale-[0.98]"
          >
            <span>
              {quantityInCart > 0
                ? `Add Another (${quantityInCart}) · ${formatPrice(activePrice)}`
                : `Add to Cart · ${formatPrice(activePrice)}`}
            </span>
            <span aria-hidden="true">+</span>
          </button>
        </div>
      </div>
    </article>
  );
}
