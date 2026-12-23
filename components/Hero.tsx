"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";

const HERO_SLIDES = [
  {
    src: "/slides/authentic-mexican-beef-tacos-queen.webp",
    alt: "Authentic Mexican beef tacos on a wooden platter",
  },
  {
    src: "/slides/chicken-quesadillas-taco-queen.webp",
    alt: "Golden chicken quesadillas with pico de gallo, guacamole, and crema",
  },
];

export default function Hero() {
  const [activeSlide, setActiveSlide] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 5000);

    return () => clearInterval(timer);
  }, []);

  return (
    <section className="relative flex min-h-[540px] items-center overflow-hidden bg-queen-dark sm:min-h-[600px] lg:min-h-[660px]">
      {/* Background Image Slider */}
      <div className="absolute inset-0">
        {HERO_SLIDES.map((slide, index) => (
          <div
            key={slide.src}
            aria-hidden={index !== activeSlide}
            className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
              index === activeSlide ? "opacity-100" : "opacity-0"
            }`}
          >
            <Image
              src={slide.src}
              alt={slide.alt}
              fill
              sizes="100vw"
              priority={index === 0}
              className="object-cover object-center"
            />
          </div>
        ))}
        {/* Dark plum & rose readability overlay */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-queen-dark/65 via-queen-dark/50 to-queen-dark/70"
        />
      </div>

      {/* Foreground Copy & CTAs */}
      <div className="relative z-10 mx-auto max-w-4xl px-4 py-20 text-center sm:px-6 md:py-24 lg:px-8 lg:py-28">
        <div className="space-y-7">
          <h1 className="font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-white drop-shadow-sm sm:text-5xl lg:text-6xl">
            Street Tacos{" "}
            <span className="text-queen-pink">Crowned in Pink</span>{" "}
            &amp; Authentic Flavor.
          </h1>

          <p className="mx-auto max-w-2xl text-base leading-relaxed text-white/90 sm:text-lg">
            Welcome to Taco Queen — where vibrant handmade pink corn tortillas,
            sizzling bistec &amp; birria, and ice-cold Pink Horchata come together
            in our signature floral patio.
          </p>

          {/* Primary CTAs */}
          <div className="flex flex-col items-center justify-center gap-3 pt-1 sm:flex-row sm:flex-wrap sm:gap-4">
            <Link
              href="/menu"
              className="inline-flex w-full items-center justify-center gap-2 rounded-none bg-queen-pink px-8 py-4 text-sm font-semibold text-white shadow-lg shadow-queen-pink/35 transition-all hover:-translate-y-0.5 hover:bg-queen-pink-dark hover:shadow-xl sm:w-auto sm:text-base"
            >
              Explore Full Menu
              <span aria-hidden="true">→</span>
            </Link>
            <Link
              href="/#visit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-none border-2 border-white/40 bg-white/10 px-7 py-3.5 text-sm font-semibold text-white backdrop-blur-sm transition-all hover:border-white hover:bg-white hover:text-queen-dark sm:w-auto sm:text-base"
            >
              Hours &amp; Location
            </Link>
          </div>
        </div>
      </div>

      {/* Slide Dots */}
      <div
        role="tablist"
        aria-label="Hero background slides"
        className="absolute bottom-6 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2.5"
      >
        {HERO_SLIDES.map((slide, index) => (
          <button
            key={slide.src}
            type="button"
            role="tab"
            aria-selected={index === activeSlide}
            aria-label={`Show slide ${index + 1}: ${slide.alt}`}
            onClick={() => setActiveSlide(index)}
            className={`h-2.5 rounded-none transition-all ${
              index === activeSlide
                ? "w-8 bg-queen-pink"
                : "w-2.5 bg-white/60 hover:bg-white"
            }`}
          />
        ))}
      </div>
    </section>
  );
}
