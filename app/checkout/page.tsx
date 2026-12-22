import type { Metadata } from "next";
import CheckoutFlow from "@/components/CheckoutFlow";

export const metadata: Metadata = {
  title: "Checkout",
  description:
    "Complete your Taco Queen pickup or delivery order in Houston.",
  alternates: {
    canonical: "/checkout",
  },
  robots: {
    index: false,
    follow: true,
  },
};

export default function CheckoutPage() {
  return (
    <div className="bg-background pb-20">
      <CheckoutFlow />
    </div>
  );
}
