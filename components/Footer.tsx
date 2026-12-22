import Image from "next/image";
import Link from "next/link";
import { siteConfig } from "@/data/site";

const PAYMENT_METHODS = [
  { src: "/icons/applepay.9a0b7c0.png", alt: "Apple Pay", width: 42, height: 26 },
  { src: "/icons/googlepay.b804649.png", alt: "Google Pay", width: 42, height: 26 },
  { src: "/icons/visa.39d96ca.png", alt: "Visa", width: 42, height: 26 },
  { src: "/icons/mc.480a4dd.png", alt: "Mastercard", width: 42, height: 26 },
];

export default function Footer() {
  return (
    <footer className="mt-auto border-t border-queen-gold/20 bg-queen-dark text-white">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Brand Column */}
          <div className="space-y-4">
            <Link href="/" className="inline-block">
              <div className="relative h-16 w-32">
                <Image
                  src="/logo/logo-tacoqueen-pink-gold.webp"
                  alt="Taco Queen Logo"
                  fill
                  sizes="128px"
                  className="object-contain object-left"
                />
              </div>
            </Link>
            <p className="max-w-xs text-sm leading-relaxed text-white/75">
              {siteConfig.description} Handcrafted daily by {siteConfig.tagline} since{" "}
              {siteConfig.established}.
            </p>
            <div className="flex items-center gap-3 pt-1">
              <a
                href={siteConfig.social.instagram}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Taco Queen on Instagram"
                className="flex h-10 w-10 items-center justify-center rounded-none border border-white/15 bg-white/5 text-queen-rose transition-all hover:border-queen-pink hover:bg-queen-pink hover:text-white"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                </svg>
              </a>
              <a
                href={siteConfig.social.tiktok}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Taco Queen on TikTok"
                className="flex h-10 w-10 items-center justify-center rounded-none border border-white/15 bg-white/5 text-queen-rose transition-all hover:border-queen-pink hover:bg-queen-pink hover:text-white"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
                </svg>
              </a>
              <a
                href={siteConfig.social.facebook}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Taco Queen on Facebook"
                className="flex h-10 w-10 items-center justify-center rounded-none border border-white/15 bg-white/5 text-queen-rose transition-all hover:border-queen-pink hover:bg-queen-pink hover:text-white"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
                </svg>
              </a>
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-queen-gold">
              Explore
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-white/75">
              <li>
                <Link href="/" className="transition-colors hover:text-queen-rose">
                  Home
                </Link>
              </li>
              <li>
                <Link href="/menu" className="transition-colors hover:text-queen-rose">
                  Full Menu
                </Link>
              </li>
              <li>
                <Link href="/menu?category=tacos" className="transition-colors hover:text-queen-rose">
                  Signature Pink Tacos
                </Link>
              </li>
              <li>
                <Link href="/menu?category=bebidas" className="transition-colors hover:text-queen-rose">
                  Pink Horchata & Postres
                </Link>
              </li>
              <li>
                <Link href="/#story" className="transition-colors hover:text-queen-rose">
                  Our Story & Catering
                </Link>
              </li>
            </ul>
          </div>

          {/* Hours */}
          <div>
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-queen-gold">
              Opening Hours
            </h3>
            <ul className="mt-4 space-y-3 text-sm text-white/75">
              <li>{siteConfig.hours.weekdays}</li>
              <li>{siteConfig.hours.weekend}</li>
            </ul>
          </div>

          {/* Location & Contact */}
          <div>
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-queen-gold">
              Visit Us
            </h3>
            <div className="mt-4 space-y-3 text-sm text-white/75">
              <p className="leading-relaxed">{siteConfig.address}</p>
              <p>
                <a
                  href={`tel:${siteConfig.phone.replace(/[^\d+]/g, "")}`}
                  className="font-medium text-queen-rose transition-colors hover:text-white"
                >
                  {siteConfig.phone}
                </a>
              </p>
              <p>
                <a
                  href={`mailto:${siteConfig.email}`}
                  className="transition-colors hover:text-queen-rose"
                >
                  {siteConfig.email}
                </a>
              </p>
              <a
                href={siteConfig.mapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1.5 rounded-none border border-queen-gold/40 px-4 py-1.5 text-xs font-semibold text-queen-gold transition-colors hover:bg-queen-gold hover:text-queen-dark"
              >
                Get Directions
                <span aria-hidden="true">→</span>
              </a>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-8 sm:flex-row">
          <p className="text-xs text-white/55">
            © 2024–2026 {siteConfig.name} — {siteConfig.tagline}. All rights reserved.
          </p>
          <div className="flex items-center gap-2.5" aria-label="Accepted payment methods">
            {PAYMENT_METHODS.map((pm) => (
              <div
                key={pm.alt}
                className="flex h-7 items-center justify-center rounded-md bg-white/95 px-2"
              >
                <Image
                  src={pm.src}
                  alt={pm.alt}
                  width={pm.width}
                  height={pm.height}
                  className="h-4 w-auto object-contain"
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
