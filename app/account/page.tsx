import type { Metadata } from "next";
import AccountPortal from "@/components/AccountPortal";

export const metadata: Metadata = {
  title: "My Taco Queen",
  description:
    "Sign in or register for your My Taco Queen account to manage your profile, view recent orders, and save addresses.",
  alternates: {
    canonical: "/account",
  },
  robots: {
    index: false,
    follow: true,
  },
};

export default function AccountPage() {
  return (
    <div className="bg-background pb-20">
      <AccountPortal />
    </div>
  );
}
