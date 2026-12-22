import type { Metadata } from "next";
import Link from "next/link";
import { siteConfig } from "@/data/site";

export const metadata: Metadata = {
  title: "Refunds & Returns Policy",
  description:
    "Read the Taco Queen refunds, returns, order cancellation, and satisfaction guarantee policy for pickup, catering, and delivery orders in Houston.",
  alternates: {
    canonical: "/refunds-and-returns",
  },
};

export default function RefundsAndReturnsPage() {
  return (
    <div className="bg-background pb-20">
      {/* Page Header */}
      <section className="border-b border-queen-rose/30 bg-gradient-to-r from-queen-blush via-white to-queen-gold-light/60 py-14 sm:py-16">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <h1 className="font-display text-4xl font-extrabold tracking-tight text-queen-dark sm:text-5xl">
            Refunds &amp; Returns Policy
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-queen-muted sm:text-base">
            At Taco Queen, we take pride in every handmade pink tortilla and
            authentic taco we serve. Because every order is prepared fresh to
            order, we have established the following policy regarding refunds,
            cancellations, and returns.
          </p>
        </div>
      </section>

      {/* Policy Content */}
      <div className="mx-auto max-w-4xl space-y-8 px-4 pt-12 sm:px-6 lg:px-8">
        {/* 1. Satisfaction Guarantee */}
        <section className="rounded-none border border-queen-rose/35 bg-white p-6 sm:p-8">
          <h2 className="font-display text-xl font-extrabold text-queen-dark sm:text-2xl">
            1. Satisfaction Guarantee
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-queen-muted sm:text-base">
            If your order is incorrect or does not meet our quality standards,
            please let us know right away so we can make it right.
          </p>
          <ul className="mt-5 space-y-4 border-t border-queen-rose/25 pt-5 text-sm leading-relaxed text-queen-muted sm:text-base">
            <li>
              <strong className="font-semibold text-queen-dark">
                Incorrect Orders:
              </strong>{" "}
              If you receive a different item than what you ordered (for
              example, you ordered Bistec and received Pollo), we will remake
              and replace the item at no additional cost or issue a full refund
              for that item.
            </li>
            <li>
              <strong className="font-semibold text-queen-dark">
                Missing Items:
              </strong>{" "}
              If an item is missing from your order, we will gladly prepare it
              for immediate pickup or refund the missing portion of your order.
            </li>
          </ul>
        </section>

        {/* 2. Refund & Return Process */}
        <section className="rounded-none border border-queen-rose/35 bg-white p-6 sm:p-8">
          <h2 className="font-display text-xl font-extrabold text-queen-dark sm:text-2xl">
            2. Refund &amp; Return Process
          </h2>
          <ul className="mt-5 space-y-4 text-sm leading-relaxed text-queen-muted sm:text-base">
            <li>
              <strong className="font-semibold text-queen-dark">
                Reporting Timeline:
              </strong>{" "}
              Please report any order issue within{" "}
              <strong className="font-semibold text-queen-dark">2 hours</strong>{" "}
              of pickup or delivery, along with your order receipt or order
              number (and a quick photo if helpful), so our team can verify the
              issue promptly.
            </li>
            <li>
              <strong className="font-semibold text-queen-dark">
                Refund Method:
              </strong>{" "}
              Approved refunds are issued back to your original payment method.
              Please allow{" "}
              <strong className="font-semibold text-queen-dark">
                3–5 business days
              </strong>{" "}
              for your bank or card issuer to post the credit.
            </li>
            <li>
              <strong className="font-semibold text-queen-dark">
                No Food Returns Required:
              </strong>{" "}
              For health and food safety reasons, we cannot accept returned food
              once it has left our premises or been delivered. You do not need
              to return the food to receive a refund or replacement for a
              verified error.
            </li>
          </ul>
        </section>

        {/* 3. Order Cancellations */}
        <section className="rounded-none border border-queen-rose/35 bg-white p-6 sm:p-8">
          <h2 className="font-display text-xl font-extrabold text-queen-dark sm:text-2xl">
            3. Order Cancellations
          </h2>
          <ul className="mt-5 space-y-4 text-sm leading-relaxed text-queen-muted sm:text-base">
            <li>
              <strong className="font-semibold text-queen-dark">
                Standard Orders (Immediate Prep):
              </strong>{" "}
              Because our kitchen begins preparing your food shortly after your
              order is placed, cancellations must be requested within{" "}
              <strong className="font-semibold text-queen-dark">
                5 minutes
              </strong>{" "}
              of ordering.
            </li>
            <li>
              <strong className="font-semibold text-queen-dark">
                Catering &amp; Scheduled Orders:
              </strong>{" "}
              For large catering orders or scheduled event bookings,
              cancellations must be made at least{" "}
              <strong className="font-semibold text-queen-dark">
                24 hours in advance
              </strong>{" "}
              to qualify for a full refund.
            </li>
          </ul>
        </section>

        {/* 4. Delivery Issues */}
        <section className="rounded-none border border-queen-rose/35 bg-white p-6 sm:p-8">
          <h2 className="font-display text-xl font-extrabold text-queen-dark sm:text-2xl">
            4. Third-Party Delivery Issues
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-queen-muted sm:text-base">
            If you placed your order through a third-party delivery platform
            such as{" "}
            <strong className="font-semibold text-queen-dark">
              Uber Eats, DoorDash, or Grubhub
            </strong>
            , please report delivery delays, driver issues, or refund requests
            directly inside that platform&apos;s app. Taco Queen is responsible
            for the accuracy and freshness of your food as it leaves our
            kitchen.
          </p>
        </section>

        {/* Contact Us */}
        <section className="rounded-none bg-queen-dark p-6 text-white sm:p-10">
          <h2 className="font-display text-2xl font-extrabold sm:text-3xl">
            Questions About Your Order?
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/80 sm:text-base">
            Please reach out directly to our Taco Queen team in Houston — we are
            always happy to help and make your experience right.
          </p>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="rounded-none border border-white/15 bg-white/5 p-4">
              <p className="font-display text-xs font-bold uppercase tracking-wider text-queen-gold">
                Taco Stand
              </p>
              <a
                href={`tel:${siteConfig.tacoStandPhone.replace(/[^\d+]/g, "")}`}
                className="mt-1 inline-block text-base font-semibold text-white transition-colors hover:text-queen-pink"
              >
                {siteConfig.tacoStandPhone}
              </a>
            </div>
            <div className="rounded-none border border-white/15 bg-white/5 p-4">
              <p className="font-display text-xs font-bold uppercase tracking-wider text-queen-gold">
                Catering &amp; Events
              </p>
              <a
                href={`tel:${siteConfig.cateringPhone.replace(/[^\d+]/g, "")}`}
                className="mt-1 inline-block text-base font-semibold text-white transition-colors hover:text-queen-pink"
              >
                {siteConfig.cateringPhone}
              </a>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <a
              href={`mailto:${siteConfig.email}?subject=Taco%20Queen%20Order%20Support`}
              className="inline-flex w-full items-center justify-center rounded-none bg-queen-pink px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-queen-pink-dark sm:w-auto"
            >
              Email Support
            </a>
            <Link
              href="/menu"
              className="inline-flex w-full items-center justify-center rounded-none border border-white/30 bg-transparent px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:border-white hover:bg-white hover:text-queen-dark sm:w-auto"
            >
              Back to Menu
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
