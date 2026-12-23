"use client";

import { useEffect, useState } from "react";
import { siteConfig } from "@/data/site";

interface CateringFormState {
  name: string;
  email: string;
  phone: string;
  address: string;
  apt: string;
  city: string;
  state: string;
  zipCode: string;
  eventDate: string;
  attendees: string;
  notes: string;
}

const INITIAL_FORM: CateringFormState = {
  name: "",
  email: "",
  phone: "",
  address: "",
  apt: "",
  city: "",
  state: "",
  zipCode: "",
  eventDate: "",
  attendees: "",
  notes: "",
};

const INPUT_CLASS =
  "w-full rounded-none border border-neutral-400 bg-white px-4 py-3 text-base text-queen-dark placeholder:text-neutral-500 focus:border-queen-pink focus:outline-none focus:ring-1 focus:ring-queen-pink sm:text-sm";

interface CateringModalProps {
  triggerLabel?: string;
  triggerClassName?: string;
}

export default function CateringModal({
  triggerLabel = "Inquire About Catering",
  triggerClassName = "w-full rounded-none bg-queen-pink px-7 py-3.5 text-center text-sm font-semibold text-white shadow-md shadow-queen-pink/25 transition-all hover:bg-queen-pink-dark sm:w-auto",
}: CateringModalProps) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<CateringFormState>(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setStatus(null);

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "catering",
          ...form,
          attendees: Number(form.attendees) || undefined,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Could not submit your catering inquiry.");
      }

      setStatus({
        type: "success",
        message:
          data.message ||
          "Thank you! Your catering inquiry has been submitted.",
      });
      setForm(INITIAL_FORM);
    } catch (err) {
      setStatus({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Something went wrong. Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setStatus(null);
          setOpen(true);
        }}
        className={triggerClassName}
      >
        {triggerLabel}
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="catering-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-queen-dark/70 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setOpen(false);
            }
          }}
        >
          <div className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-none bg-white p-6 shadow-2xl sm:p-10">
            {/* Close Button */}
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close catering inquiry modal"
              className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-none border border-neutral-300 text-queen-dark transition-colors hover:border-queen-pink hover:bg-queen-pink hover:text-white"
            >
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
              >
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>

            <h2
              id="catering-modal-title"
              className="pr-10 text-center font-display text-lg font-bold text-queen-dark sm:text-xl"
            >
              Reserve a Feast fit via the form below or call us at{" "}
              <a
                href={`tel:${siteConfig.phone.replace(/[^\d+]/g, "")}`}
                className="whitespace-nowrap underline decoration-queen-pink underline-offset-4 hover:text-queen-pink"
              >
                {siteConfig.phone}
              </a>
            </h2>

            <form onSubmit={handleSubmit} className="mt-6 space-y-3.5">
              {/* Row 1: Name */}
              <div>
                <label htmlFor="catering-name" className="sr-only">
                  Name
                </label>
                <input
                  id="catering-name"
                  name="name"
                  type="text"
                  required
                  value={form.name}
                  onChange={handleChange}
                  placeholder="Name"
                  className={INPUT_CLASS}
                />
              </div>

              {/* Row 2: Email | Phone Number */}
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="catering-email" className="sr-only">
                    Email
                  </label>
                  <input
                    id="catering-email"
                    name="email"
                    type="email"
                    required
                    value={form.email}
                    onChange={handleChange}
                    placeholder="Email"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="catering-phone" className="sr-only">
                    Phone Number
                  </label>
                  <input
                    id="catering-phone"
                    name="phone"
                    type="tel"
                    required
                    value={form.phone}
                    onChange={handleChange}
                    placeholder="Phone Number"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              {/* Row 3: Address | Apt, suite, etc. */}
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="catering-address" className="sr-only">
                    Address
                  </label>
                  <input
                    id="catering-address"
                    name="address"
                    type="text"
                    required
                    value={form.address}
                    onChange={handleChange}
                    placeholder="Address"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="catering-apt" className="sr-only">
                    Apt, suite, etc.
                  </label>
                  <input
                    id="catering-apt"
                    name="apt"
                    type="text"
                    value={form.apt}
                    onChange={handleChange}
                    placeholder="Apt, suite, etc."
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              {/* Row 4: City | State | Zip Code */}
              <div className="grid gap-3.5 sm:grid-cols-3">
                <div>
                  <label htmlFor="catering-city" className="sr-only">
                    City
                  </label>
                  <input
                    id="catering-city"
                    name="city"
                    type="text"
                    required
                    value={form.city}
                    onChange={handleChange}
                    placeholder="City"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="catering-state" className="sr-only">
                    State
                  </label>
                  <input
                    id="catering-state"
                    name="state"
                    type="text"
                    required
                    value={form.state}
                    onChange={handleChange}
                    placeholder="State"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="catering-zip" className="sr-only">
                    Zip Code
                  </label>
                  <input
                    id="catering-zip"
                    name="zipCode"
                    type="text"
                    required
                    value={form.zipCode}
                    onChange={handleChange}
                    placeholder="Zip Code"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              {/* Row 5: Event Date | Number of Attendees */}
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="catering-date" className="sr-only">
                    Event Date
                  </label>
                  <input
                    id="catering-date"
                    name="eventDate"
                    type="date"
                    required
                    value={form.eventDate}
                    onChange={handleChange}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="catering-attendees" className="sr-only">
                    Number of Attendees
                  </label>
                  <input
                    id="catering-attendees"
                    name="attendees"
                    type="number"
                    min={1}
                    required
                    value={form.attendees}
                    onChange={handleChange}
                    placeholder="Number of Attendees"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              {/* Row 6: Notes */}
              <div>
                <label htmlFor="catering-notes" className="sr-only">
                  Notes
                </label>
                <textarea
                  id="catering-notes"
                  name="notes"
                  rows={4}
                  value={form.notes}
                  onChange={handleChange}
                  placeholder="Notes"
                  className={INPUT_CLASS}
                />
              </div>

              {status && (
                <div
                  role="status"
                  className={`rounded-none border px-4 py-3 text-sm font-medium ${
                    status.type === "success"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-rose-200 bg-rose-50 text-rose-800"
                  }`}
                >
                  {status.message}
                </div>
              )}

              <div className="flex justify-center pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-none bg-queen-pink px-9 py-4 font-display text-sm font-bold uppercase tracking-wider text-white transition-colors hover:bg-queen-pink-dark disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                >
                  {submitting ? "SUBMITTING..." : "BOOK ROYAL BANQUET"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
