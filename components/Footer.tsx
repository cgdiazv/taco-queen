import Image from "next/image";
import Link from "next/link";
import CateringModal from "@/components/CateringModal";
import { siteConfig } from "@/data/site";

const PAYMENT_METHODS = [
  { src: "/icons/applepay.9a0b7c0.png", alt: "Apple Pay", width: 42, height: 26 },
  { src: "/icons/googlepay.b804649.png", alt: "Google Pay", width: 42, height: 26 },
  { src: "/icons/visa.39d96ca.png", alt: "Visa", width: 42, height: 26 },
  { src: "/icons/mc.480a4dd.png", alt: "Mastercard", width: 42, height: 26 },
];

const LEFT_LINKS = [
  { label: "Home", href: "/" },
  { label: "Menu", href: "/menu" },
  { label: "My Taco Queen", href: "/account" },
];

const RIGHT_LINKS = [
  { label: "Location", href: "/#visit" },
  { label: "Catering Inquiry", href: "/#story", isCateringModal: true },
  { label: "Refunds & Returns", href: "/refunds-and-returns" },
];

export default function Footer() {
  return (
    <footer className="mt-auto border-t border-neutral-200 bg-white text-queen-dark">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        {/* 3-Column Main Grid */}
        <div className="grid gap-10 lg:grid-cols-3 lg:gap-0 lg:divide-x lg:divide-neutral-200">
          {/* Left Column: LINKS */}
          <div className="text-center lg:pr-10 lg:text-left">
            <h3 className="font-display text-lg font-extrabold uppercase tracking-wide text-black">
              LINKS
            </h3>
            <div className="mx-auto mt-6 grid max-w-xs grid-cols-2 gap-x-8 gap-y-4 text-sm lg:mx-0 lg:max-w-none">
              <ul className="space-y-4">
                {LEFT_LINKS.map((item) => (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      className="text-neutral-800 transition-colors hover:text-queen-pink"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
              <ul className="space-y-4">
                {RIGHT_LINKS.map((item) => (
                  <li key={item.label}>
                    {item.isCateringModal ? (
                      <CateringModal
                        triggerLabel={item.label}
                        triggerClassName="cursor-pointer text-center text-neutral-800 transition-colors hover:text-queen-pink lg:text-left"
                      />
                    ) : (
                      <Link
                        href={item.href}
                        className="text-neutral-800 transition-colors hover:text-queen-pink"
                      >
                        {item.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Center Column: Illustration & Bible Verse */}
          <div className="flex flex-col items-center text-center lg:px-10">
            <div className="relative h-44 w-56">
              <Image
                src="/images/tus_planes_los_planes_de_dios.webp"
                alt="Tus planes, Los planes de Dios"
                fill
                sizes="224px"
                className="object-contain"
              />
            </div>
            <p className="mt-4 max-w-sm text-xs leading-relaxed text-neutral-600 sm:text-sm">
              So do not fear, for I am with you; do not be dismayed, for I am
              your God. I will strengthen you and help you; I will uphold you
              with my righteous right hand. –{" "}
              <strong className="font-semibold italic text-neutral-900">
                Isaiah 41:10
              </strong>
            </p>
          </div>

          {/* Right Column: OPENING HOURS & CONTACT US */}
          <div className="text-center lg:pl-10 lg:text-right">
            <div>
              <h3 className="font-display text-lg font-extrabold uppercase tracking-wide text-black">
                OPENING HOURS
              </h3>
              <div className="mt-4 space-y-3 text-sm text-neutral-800">
                <p>{siteConfig.hours.days}</p>
                <p>{siteConfig.hours.time}</p>
              </div>
            </div>

            <div className="mt-8">
              <h3 className="font-display text-lg font-extrabold uppercase tracking-wide text-black">
                CONTACT US
              </h3>
              <div className="mt-4 space-y-3 text-sm text-neutral-800">
                <p>
                  Taco Stand{" "}
                  <a
                    href={`tel:${siteConfig.tacoStandPhone.replace(/[^\d+]/g, "")}`}
                    className="transition-colors hover:text-queen-pink"
                  >
                    {siteConfig.tacoStandPhone}
                  </a>
                </p>
                <p>
                  Catering{" "}
                  <a
                    href={`tel:${siteConfig.cateringPhone.replace(/[^\d+]/g, "")}`}
                    className="transition-colors hover:text-queen-pink"
                  >
                    {siteConfig.cateringPhone}
                  </a>
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Divider with Centered Social Icons */}
        <div className="mt-12 flex items-center gap-6">
          <div aria-hidden="true" className="h-px flex-1 bg-neutral-200" />
          <div className="flex items-center gap-3">
            <a
              href={siteConfig.social.instagram}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Taco Queen on Instagram"
              className="flex h-10 w-10 items-center justify-center rounded-none border border-neutral-300 bg-white text-neutral-900 transition-colors hover:border-queen-pink hover:bg-queen-pink hover:text-white"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
              >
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
              className="flex h-10 w-10 items-center justify-center rounded-none border border-neutral-300 bg-white text-neutral-900 transition-colors hover:border-queen-pink hover:bg-queen-pink hover:text-white"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
              </svg>
            </a>
            <a
              href={siteConfig.mapUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Taco Queen on Google Maps"
              className="flex h-10 w-10 items-center justify-center rounded-none border border-neutral-300 bg-white text-neutral-900 transition-colors hover:border-queen-pink hover:bg-queen-pink hover:text-white"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                <path d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z" />
              </svg>
            </a>
          </div>
          <div aria-hidden="true" className="h-px flex-1 bg-neutral-200" />
        </div>

        {/* Copyright & Payment Methods */}
        <div className="mt-8 flex flex-col items-center justify-between gap-4 sm:flex-row">
          <p className="text-center text-xs text-neutral-500 sm:text-left">
            © 2024–2026 {siteConfig.name} — {siteConfig.tagline}. All rights reserved.
          </p>
          <div className="flex items-center gap-2.5" aria-label="Accepted payment methods">
            {PAYMENT_METHODS.map((pm) => (
              <div
                key={pm.alt}
                className="flex h-8 w-14 items-center justify-center rounded-none border border-neutral-200 bg-white px-2"
              >
                <Image
                  src={pm.src}
                  alt={pm.alt}
                  width={pm.width}
                  height={pm.height}
                  className="max-h-4 max-w-full object-contain"
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
