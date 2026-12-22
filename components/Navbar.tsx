"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_LINKS = [
  { href: "/", label: "HOME" },
  { href: "/menu", label: "MENU" },
  { href: "/#story", label: "MY TACO QUEEN" },
  { href: "/#visit", label: "LOCATION" },
];

export default function Navbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-queen-rose/20 bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        {/* Brand Logo */}
        <Link
          href="/"
          className="flex shrink-0 items-center focus:outline-none"
          aria-label="Taco Queen Home"
        >
          <div className="relative h-16 w-36 sm:h-20 sm:w-44">
            <Image
              src="/logo/logo-tacoqueen-pink-gold.webp"
              alt="Taco Queen — By Los Tacos Famous"
              fill
              sizes="(max-width: 640px) 144px, 176px"
              className="object-contain object-left"
              priority
            />
          </div>
        </Link>

        {/* Desktop Nav Links + Rectangular Pink CTA */}
        <div className="hidden items-center gap-7 lg:gap-9 md:flex">
          <nav aria-label="Primary" className="flex items-center gap-6 lg:gap-8">
            {NAV_LINKS.map((link) => {
              const isActive =
                link.href === "/"
                  ? pathname === "/"
                  : !link.href.includes("#") && pathname.startsWith(link.href);

              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`font-display text-sm font-bold uppercase tracking-wider transition-colors ${
                    isActive
                      ? "text-queen-pink-dark"
                      : "text-queen-pink hover:text-queen-pink-dark"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <Link
            href="/menu#order"
            className="inline-flex items-center justify-center bg-queen-pink px-8 py-4 font-display text-sm font-bold uppercase tracking-wider text-white transition-colors hover:bg-queen-pink-dark"
          >
            ORDER NOW
          </Link>
        </div>

        {/* Mobile Menu Button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav"
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          className="inline-flex h-11 w-11 items-center justify-center border border-queen-pink/30 bg-white text-queen-pink transition-colors hover:bg-queen-pink hover:text-white md:hidden"
        >
          {mobileOpen ? (
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.25}
              strokeLinecap="round"
            >
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          ) : (
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.25}
              strokeLinecap="round"
            >
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          )}
        </button>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div
          id="mobile-nav"
          className="border-t border-queen-rose/25 bg-white px-4 pb-6 pt-4 shadow-lg md:hidden"
        >
          <nav aria-label="Mobile" className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => {
              const isActive =
                link.href === "/"
                  ? pathname === "/"
                  : !link.href.includes("#") && pathname.startsWith(link.href);

              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className={`px-3 py-3 font-display text-sm font-bold uppercase tracking-wider transition-colors ${
                    isActive
                      ? "bg-queen-blush text-queen-pink-dark"
                      : "text-queen-pink hover:bg-queen-blush/60 hover:text-queen-pink-dark"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
            <Link
              href="/menu#order"
              onClick={() => setMobileOpen(false)}
              className="mt-3 w-full bg-queen-pink px-6 py-4 text-center font-display text-sm font-bold uppercase tracking-wider text-white transition-colors hover:bg-queen-pink-dark"
            >
              ORDER NOW
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
