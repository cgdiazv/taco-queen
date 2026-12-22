import Image from "next/image";
import Link from "next/link";
import CateringModal from "@/components/CateringModal";
import FoodBar from "@/components/FoodBar";
import Hero from "@/components/Hero";
import MenuCard from "@/components/MenuCard";
import { getFeaturedMenuItems } from "@/data/menu";
import { siteConfig } from "@/data/site";

export default function HomePage() {
  const featuredItems = getFeaturedMenuItems();

  return (
    <>
      <Hero />
      <FoodBar />

      {/* Featured Menu Highlights */}
      <section className="py-16 sm:py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-display text-3xl font-extrabold tracking-tight text-queen-dark sm:text-4xl">
                Featured From Our Kitchen
              </h2>
              <p className="mt-2 max-w-xl text-sm text-queen-muted sm:text-base">
                The signature pink tacos, loaded combos, and refreshing drinks
                our guests come back for every week.
              </p>
            </div>
            <Link
              href="/menu"
              className="inline-flex items-center gap-2 rounded-none bg-queen-dark px-6 py-3 text-sm font-semibold text-white transition-all hover:bg-queen-pink"
            >
              See Full Menu
              <span aria-hidden="true">→</span>
            </Link>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featuredItems.map((item) => (
              <MenuCard key={item.id} item={item} />
            ))}
          </div>
        </div>
      </section>

      {/* Our Story & Catering Section */}
      <section
        id="story"
        className="scroll-mt-20 bg-gradient-to-b from-queen-blush/70 via-queen-blush/35 to-white py-16 sm:py-20 lg:py-24"
      >
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          {/* Images Collage */}
          <div className="grid grid-cols-12 gap-4 lg:col-span-6">
            <div className="relative col-span-7 aspect-[3/4] overflow-hidden rounded-none border-4 border-white shadow-xl">
              <Image
                src="/images/catering-taco-queen2.webp"
                alt="Taco Queen pink taco catering spread with guacamole and fresh flowers"
                fill
                sizes="(max-width: 1024px) 60vw, 30vw"
                className="object-cover"
              />
            </div>
            <div className="col-span-5 flex flex-col gap-4">
              <div className="relative aspect-square overflow-hidden rounded-none border-4 border-white shadow-lg">
                <Image
                  src="/slides/authentic-mexican-beef-tacos-queen.webp"
                  alt="Authentic Mexican beef tacos served on a wooden platter"
                  fill
                  sizes="(max-width: 1024px) 40vw, 20vw"
                  className="object-cover"
                />
              </div>
              <div className="flex flex-1 flex-col justify-center rounded-none bg-queen-dark p-5 text-white shadow-lg">
                <span className="font-display text-3xl font-extrabold text-queen-gold">
                  Est. 2024
                </span>
                <p className="mt-1 text-xs leading-relaxed text-white/80">
                  Crafted with family recipes by Los Tacos Famous — bold flavor,
                  unforgettable pink hospitality.
                </p>
              </div>
            </div>
          </div>

          {/* Story Copy */}
          <div className="space-y-6 lg:col-span-6">
            <h2 className="font-display text-3xl font-extrabold leading-tight text-queen-dark sm:text-4xl">
              Traditional Mexican Soul Meets Modern Royal Flair.
            </h2>
            <p className="text-base leading-relaxed text-queen-muted">
              Born from the beloved culinary tradition of{" "}
              <strong className="font-semibold text-queen-dark">
                Los Tacos Famous
              </strong>
              , Taco Queen was created to turn every taco night into a celebration.
              We press our signature pink tortillas fresh each morning using natural
              ingredients, slow-simmer our birria overnight, and blend every batch
              of Pink Horchata from scratch.
            </p>
            <p className="text-base leading-relaxed text-queen-muted">
              Whether you&apos;re snapping photos under our neon crown on the floral
              patio or booking our pink taco bar for weddings, birthdays, and
              private events, every plate is served fit for royalty.
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <CateringModal />
            </div>
          </div>
        </div>
      </section>

      {/* Hours & Location Section */}
      <section id="visit" className="scroll-mt-20 py-16 sm:py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="overflow-hidden rounded-none bg-queen-dark text-white shadow-2xl">
            <div className="grid lg:grid-cols-12">
              {/* Info Column */}
              <div className="space-y-8 p-8 sm:p-10 lg:col-span-7 lg:p-14">
                <div>
                  <h2 className="font-display text-3xl font-extrabold sm:text-4xl">
                    Hours &amp; Location
                  </h2>
                  <p className="mt-2 text-sm text-white/75 sm:text-base">
                    Pull up a pink chair, enjoy fresh-off-the-grill tacos, and grab
                    an ice-cold horchata with friends and family.
                  </p>
                </div>

                <div className="grid gap-6 sm:grid-cols-2">
                  {/* Opening Hours */}
                  <div className="rounded-none border border-white/10 bg-white/5 p-5">
                    <h3 className="font-display text-sm font-bold uppercase tracking-wider text-queen-gold">
                      Opening Hours
                    </h3>
                    <ul className="mt-4 space-y-3 text-sm text-white/85">
                      <li>{siteConfig.hours.weekdays}</li>
                      <li>{siteConfig.hours.weekend}</li>
                    </ul>
                  </div>

                  {/* Address & Phone */}
                  <div className="flex flex-col justify-between rounded-none border border-white/10 bg-white/5 p-5">
                    <div>
                      <h3 className="font-display text-sm font-bold uppercase tracking-wider text-queen-gold">
                        Find Us
                      </h3>
                      <p className="mt-4 text-sm leading-relaxed text-white/85">
                        {siteConfig.address}
                      </p>
                      <p className="mt-3 text-sm">
                        <a
                          href={`tel:${siteConfig.phone.replace(/[^\d+]/g, "")}`}
                          className="font-semibold text-queen-rose hover:text-white"
                        >
                          {siteConfig.phone}
                        </a>
                      </p>
                    </div>

                    <a
                      href={siteConfig.mapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-6 inline-flex w-fit items-center gap-2 rounded-none bg-queen-pink px-5 py-2.5 text-xs font-semibold text-white transition-all hover:bg-queen-pink-dark"
                    >
                      Open in Google Maps
                      <span aria-hidden="true">→</span>
                    </a>
                  </div>
                </div>
              </div>

              {/* Right Image Feature */}
              <div className="relative min-h-72 lg:col-span-5">
                <Image
                  src="/slides/chicken-quesadillas-taco-queen.webp"
                  alt="Crispy golden Taco Queen quesadillas with guacamole and salsa"
                  fill
                  sizes="(max-width: 1024px) 100vw, 42vw"
                  className="object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-queen-dark/70 via-queen-dark/15 to-transparent lg:bg-gradient-to-r lg:from-queen-dark/60 lg:via-transparent" />
                <div className="absolute bottom-6 left-6 right-6 rounded-none border border-white/15 bg-queen-dark/75 p-4 backdrop-blur-md">
                  <p className="font-display text-sm font-bold text-queen-gold">
                    Ordering for Pickup?
                  </p>
                  <p className="mt-1 text-xs text-white/80">
                    Build your bag online and send your request straight to our kitchen.
                  </p>
                  <Link
                    href="/menu"
                    className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-queen-rose hover:text-white"
                  >
                    Start Pickup Order →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
