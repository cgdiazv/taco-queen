"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCart } from "@/components/CartContext";

const NAV_LINKS = [
  { href: "/", label: "HOME" },
  { href: "/menu", label: "MENU" },
  { href: "/account", label: "MY TACO QUEEN" },
  { href: "/#visit", label: "LOCATION" },
];

export default function Navbar() {
  const pathname = usePathname();
  const { totalItems, openCart } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileOpen]);

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-queen-rose/20 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          {/* Mobile Menu Toggle Button (Left End) */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav"
            aria-label={
              mobileOpen ? "Close navigation menu" : "Open navigation menu"
            }
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center text-queen-pink transition-colors hover:text-queen-pink-dark md:hidden"
          >
            {mobileOpen ? (
              <svg
                className="h-7 w-7"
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
                className="h-7 w-7"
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

          {/* Brand Logo (Centered on mobile, left-aligned on desktop) */}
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
                className="object-contain object-center md:object-left"
                priority
              />
            </div>
          </Link>

          {/* Mobile Cart Icon Button (Right End) */}
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              openCart();
            }}
            aria-label={
              totalItems > 0
                ? `Open cart with ${totalItems} ${totalItems === 1 ? "item" : "items"}`
                : "Open cart"
            }
            className="relative inline-flex h-11 w-11 shrink-0 items-center justify-center text-queen-pink transition-colors hover:text-queen-pink-dark md:hidden"
          >
            <svg
              className="h-6 w-6"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
              <path d="M3 6h18" />
              <path d="M16 10a4 4 0 0 1-8 0" />
            </svg>
            {totalItems > 0 && (
              <span className="absolute right-0.5 top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-queen-dark px-1 font-display text-[10px] font-bold leading-none text-white">
                {totalItems > 99 ? "99+" : totalItems}
              </span>
            )}
          </button>

          {/* Desktop Nav Links + Rectangular Pink CTA */}
          <div className="hidden items-center gap-7 md:flex lg:gap-9">
            <nav
              aria-label="Primary"
              className="flex items-center gap-6 lg:gap-8"
            >
              {NAV_LINKS.map((link) => {
                const isActive =
                  link.href === "/"
                    ? pathname === "/"
                    : !link.href.includes("#") &&
                      pathname.startsWith(link.href);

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
              href="/menu"
              className="inline-flex items-center justify-center bg-queen-pink px-8 py-4 font-display text-sm font-bold uppercase tracking-wider text-white transition-colors hover:bg-queen-pink-dark"
            >
              ORDER NOW
            </Link>
          </div>
        </div>
      </header>

      {/* Mobile Left Slide-In Drawer */}
      <div
        id="mobile-nav"
        role="dialog"
        aria-modal="true"
        aria-label="Mobile navigation menu"
        aria-hidden={!mobileOpen}
        className={`fixed inset-0 z-50 transition-opacity duration-300 md:hidden ${
          mobileOpen
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
      >
        {/* Backdrop */}
        <div
          aria-hidden="true"
          onClick={() => setMobileOpen(false)}
          className="absolute inset-0 bg-queen-dark/60 backdrop-blur-xs"
        />

        {/* Left Drawer Panel */}
        <aside
          className={`relative flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-2xl transition-transform duration-300 ease-out ${
            mobileOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          {/* Drawer Header */}
          <div className="flex items-center justify-between border-b border-queen-rose/25 px-5 py-4">
            <Link
              href="/"
              onClick={() => setMobileOpen(false)}
              tabIndex={mobileOpen ? undefined : -1}
              className="relative h-12 w-28 shrink-0"
              aria-label="Taco Queen Home"
            >
              <Image
                src="/logo/logo-tacoqueen-pink-gold.webp"
                alt="Taco Queen — By Los Tacos Famous"
                fill
                sizes="112px"
                className="object-contain object-left"
              />
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              tabIndex={mobileOpen ? undefined : -1}
              aria-label="Close navigation menu"
              className="inline-flex h-10 w-10 items-center justify-center text-queen-pink transition-colors hover:text-queen-pink-dark"
            >
              <svg
                className="h-6 w-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.25}
                strokeLinecap="round"
              >
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Drawer Navigation Links */}
          <nav
            aria-label="Mobile"
            className="flex flex-1 flex-col gap-1 overflow-y-auto px-4 py-5"
          >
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
                  tabIndex={mobileOpen ? undefined : -1}
                  className={`px-4 py-3.5 font-display text-sm font-bold uppercase tracking-wider transition-colors ${
                    isActive
                      ? "bg-queen-blush text-queen-pink-dark"
                      : "text-queen-pink hover:bg-queen-blush/60 hover:text-queen-pink-dark"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          {/* Drawer Bottom CTA */}
          <div className="border-t border-queen-rose/25 p-4">
            <Link
              href="/menu"
              onClick={() => setMobileOpen(false)}
              tabIndex={mobileOpen ? undefined : -1}
              className="block w-full bg-queen-pink px-6 py-4 text-center font-display text-sm font-bold uppercase tracking-wider text-white transition-colors hover:bg-queen-pink-dark"
            >
              ORDER NOW
            </Link>
          </div>
        </aside>
      </div>
    </>
  );
}
