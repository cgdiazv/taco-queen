import { Fragment } from "react";

const BAR_ITEMS = [
  "Tacos",
  "Burritos",
  "Tortas",
  "Quesadillas",
  "Tacos",
  "Burritos",
];

export default function FoodBar() {
  return (
    <div
      aria-label="Featured food specialties"
      className="border-y border-queen-pink-dark/20 bg-queen-pink px-4 py-3.5"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-4 gap-y-2 text-center sm:gap-x-6">
        {BAR_ITEMS.map((item, index) => (
          <Fragment key={`${item}-${index}`}>
            <span className="font-display text-sm font-bold uppercase tracking-[0.2em] text-white sm:text-base">
              {item}
            </span>
            {index < BAR_ITEMS.length - 1 && (
              <span aria-hidden="true" className="text-queen-gold-light">
                ✦
              </span>
            )}
          </Fragment>
        ))}
      </div>
    </div>
  );
}
