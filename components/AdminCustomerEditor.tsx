"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthContext";
import { formatPrice } from "@/data/menu";

const ADMIN_EMAILS = new Set(["info@tacoqueens.com", "cgdiazv@gmail.com"]);

const INPUT_CLASS =
  "w-full rounded-none border border-queen-rose/60 bg-white px-4 py-3 text-sm text-queen-dark placeholder:text-queen-muted/70 focus:border-queen-pink focus:outline-none focus:ring-1 focus:ring-queen-pink";

const LABEL_CLASS =
  "mb-1.5 block font-display text-xs font-bold uppercase tracking-wider text-queen-dark";

type CustomerSource = "website" | "square_pos" | "both";

interface CustomerDetail {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  address: string;
  city: string;
  state: string;
  postcode: string;
  country: string;
  userId: string;
  squareCustomerId: string;
  source: CustomerSource;
  orderCount: number;
  totalSpent: number;
  notes: string;
  lastOrderAtIso: string | null;
  updatedAtIso: string | null;
}

interface CustomerOrderSummary {
  id: string;
  reference: string;
  status: string;
  total: number;
  itemCount: number;
  dateIso: string | null;
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function getOrderStatusClasses(status: string): string {
  switch (status) {
    case "Completed":
      return "border-emerald-200 bg-emerald-50 text-emerald-800";
    case "Ready for Pickup":
      return "border-sky-200 bg-sky-50 text-sky-800";
    case "Cancelled":
      return "border-rose-200 bg-rose-50 text-rose-800";
    default:
      return "border-amber-200 bg-amber-50 text-amber-800";
  }
}

async function readJsonResponse<T>(response: Response): Promise<T> {
  const raw = await response.text();
  if (!raw.trim()) {
    throw new Error(`Server returned HTTP ${response.status} with an empty response.`);
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new Error(`Server returned HTTP ${response.status} (non-JSON response).`);
  }
}

function CustomerEditorForm({
  initialCustomer,
  orders,
  getIdToken,
  onUpdated,
}: {
  initialCustomer: CustomerDetail;
  orders: CustomerOrderSummary[];
  getIdToken: () => Promise<string>;
  onUpdated: (next: CustomerDetail) => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialCustomer.name);
  const [email, setEmail] = useState(initialCustomer.email);
  const [phone, setPhone] = useState(initialCustomer.phone);
  const [company, setCompany] = useState(initialCustomer.company);
  const [address, setAddress] = useState(initialCustomer.address);
  const [city, setCity] = useState(initialCustomer.city);
  const [stateCode, setStateCode] = useState(initialCustomer.state);
  const [postcode, setPostcode] = useState(initialCustomer.postcode);
  const [country, setCountry] = useState(initialCustomer.country || "US");
  const [source, setSource] = useState<CustomerSource>(initialCustomer.source);
  const [notes, setNotes] = useState(initialCustomer.notes);
  const [syncToSquare, setSyncToSquare] = useState(
    Boolean(initialCustomer.squareCustomerId)
  );

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!name.trim()) {
      setFeedback({
        type: "error",
        message: "Please enter the customer's name.",
      });
      return;
    }

    setSaving(true);
    setFeedback(null);

    try {
      const idToken = await getIdToken();
      const response = await fetch(
        `/api/admin/customers/${encodeURIComponent(initialCustomer.id)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            phone: phone.trim(),
            company: company.trim(),
            address: address.trim(),
            city: city.trim(),
            state: stateCode.trim(),
            postcode: postcode.trim(),
            country: country.trim(),
            source,
            notes: notes.trim(),
            syncToSquare,
          }),
        }
      );

      const data = await readJsonResponse<{
        customer?: CustomerDetail;
        squareSynced?: boolean;
        squareMessage?: string;
        error?: string;
      }>(response);

      if (!response.ok || !data.customer) {
        throw new Error(data.error || "Failed to save customer changes.");
      }

      onUpdated(data.customer);
      const suffix = data.squareSynced
        ? " and synced to Square POS."
        : data.squareMessage
          ? `. (${data.squareMessage})`
          : ".";

      setFeedback({
        type: "success",
        message: `"${data.customer.name}" saved${suffix}`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Failed to save customer changes.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    setFeedback(null);
    try {
      const idToken = await getIdToken();
      const response = await fetch(
        `/api/admin/customers/${encodeURIComponent(initialCustomer.id)}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${idToken}` },
        }
      );
      const data = await readJsonResponse<{ deleted?: boolean; error?: string }>(
        response
      );
      if (!response.ok || !data.deleted) {
        throw new Error(data.error || "Failed to delete customer.");
      }
      router.push("/admin?section=customers");
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error ? err.message : "Failed to delete customer.",
      });
      setDeleting(false);
      setConfirmDelete(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="grid gap-8 xl:grid-cols-12">
      {/* Left Main Form Column */}
      <div className="space-y-6 xl:col-span-8">
        {feedback && (
          <div
            role="status"
            className={`rounded-none border px-4 py-3 text-sm font-medium ${
              feedback.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {feedback.message}
          </div>
        )}

        {/* Customer Information */}
        <section className="rounded-none border border-queen-rose/35 bg-white p-6 sm:p-8">
          <h2 className="font-display text-lg font-extrabold text-queen-dark">
            Customer Information
          </h2>

          <div className="mt-5 space-y-4">
            <div>
              <label htmlFor="cust-name" className={LABEL_CLASS}>
                Full Name
              </label>
              <input
                id="cust-name"
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cust-phone" className={LABEL_CLASS}>
                  Phone
                </label>
                <input
                  id="cust-phone"
                  type="tel"
                  maxLength={30}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="(346) 555-0199"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="cust-email" className={LABEL_CLASS}>
                  Email
                </label>
                <input
                  id="cust-email"
                  type="email"
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="customer@example.com"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cust-company" className={LABEL_CLASS}>
                  Company (Optional)
                </label>
                <input
                  id="cust-company"
                  type="text"
                  maxLength={120}
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="cust-source" className={LABEL_CLASS}>
                  Source
                </label>
                <select
                  id="cust-source"
                  value={source}
                  onChange={(e) => setSource(e.target.value as CustomerSource)}
                  className={INPUT_CLASS}
                >
                  <option value="website">Website</option>
                  <option value="square_pos">Square POS</option>
                  <option value="both">Website &amp; Square POS</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="cust-notes" className={LABEL_CLASS}>
                Internal / Square Notes
              </label>
              <textarea
                id="cust-notes"
                rows={4}
                maxLength={1000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Preferences, VIP notes, allergy info, or catering follow-ups..."
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </section>

        {/* Address */}
        <section className="rounded-none border border-queen-rose/35 bg-white p-6 sm:p-8">
          <h2 className="font-display text-lg font-extrabold text-queen-dark">
            Billing / Delivery Address
          </h2>

          <div className="mt-5 space-y-4">
            <div>
              <label htmlFor="cust-address" className={LABEL_CLASS}>
                Street Address
              </label>
              <input
                id="cust-address"
                type="text"
                maxLength={200}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="123 Main St"
                className={INPUT_CLASS}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cust-city" className={LABEL_CLASS}>
                  City
                </label>
                <input
                  id="cust-city"
                  type="text"
                  maxLength={100}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Houston"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="cust-state" className={LABEL_CLASS}>
                  State
                </label>
                <input
                  id="cust-state"
                  type="text"
                  maxLength={50}
                  value={stateCode}
                  onChange={(e) => setStateCode(e.target.value)}
                  placeholder="TX"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cust-postcode" className={LABEL_CLASS}>
                  Postal Code
                </label>
                <input
                  id="cust-postcode"
                  type="text"
                  maxLength={30}
                  value={postcode}
                  onChange={(e) => setPostcode(e.target.value)}
                  placeholder="77433"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="cust-country" className={LABEL_CLASS}>
                  Country
                </label>
                <input
                  id="cust-country"
                  type="text"
                  maxLength={20}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="US"
                  className={INPUT_CLASS}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Order History */}
        <section className="rounded-none border border-queen-rose/35 bg-white p-6 sm:p-8">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-extrabold text-queen-dark">
              Order History
            </h2>
            <span className="text-xs font-semibold uppercase tracking-wider text-queen-muted">
              {orders.length} {orders.length === 1 ? "order" : "orders"}
            </span>
          </div>

          {orders.length === 0 ? (
            <p className="mt-4 text-sm text-queen-muted">
              No website orders matched to this customer yet.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto border border-queen-rose/30">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-queen-rose/30 bg-queen-blush/40 font-display text-xs font-bold uppercase tracking-wider text-queen-dark">
                    <th className="px-4 py-3">Order #</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Items</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-queen-rose/20">
                  {orders.map((ord) => (
                    <tr key={ord.id}>
                      <td className="whitespace-nowrap px-4 py-3 font-display font-extrabold text-queen-pink">
                        #{ord.reference}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-queen-muted">
                        {formatDate(ord.dateIso)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-queen-muted">
                        {ord.itemCount}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className={`inline-block border px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide ${getOrderStatusClasses(ord.status)}`}
                        >
                          {ord.status}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-display font-extrabold text-queen-dark">
                        {formatPrice(ord.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Right Summary & Actions Column */}
      <div className="space-y-6 xl:col-span-4">
        <section className="rounded-none border border-queen-rose/35 bg-white p-6">
          <h2 className="font-display text-lg font-extrabold text-queen-dark">
            Customer Summary
          </h2>

          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between border-b border-queen-rose/20 pb-2.5">
              <dt className="text-queen-muted">Orders</dt>
              <dd className="font-display font-extrabold text-queen-dark">
                {initialCustomer.orderCount}
              </dd>
            </div>
            <div className="flex items-center justify-between border-b border-queen-rose/20 pb-2.5">
              <dt className="text-queen-muted">Total Spent</dt>
              <dd className="font-display font-extrabold text-queen-dark">
                {formatPrice(initialCustomer.totalSpent)}
              </dd>
            </div>
            <div className="flex items-center justify-between border-b border-queen-rose/20 pb-2.5">
              <dt className="text-queen-muted">Last Order</dt>
              <dd className="text-xs font-medium text-queen-dark">
                {formatDate(initialCustomer.lastOrderAtIso)}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-queen-muted">Square POS</dt>
              <dd>
                {initialCustomer.squareCustomerId ? (
                  <span className="inline-block border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-emerald-800">
                    Synced
                  </span>
                ) : (
                  <span className="inline-block border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-amber-800">
                    Pending
                  </span>
                )}
              </dd>
            </div>
          </dl>

          {initialCustomer.squareCustomerId && (
            <p className="mt-3 break-all border border-queen-rose/30 bg-queen-blush/30 px-3 py-2 font-mono text-xs text-queen-muted">
              Square ID: {initialCustomer.squareCustomerId}
            </p>
          )}

          <label className="mt-5 flex items-start gap-3 border-t border-queen-rose/25 pt-4 text-sm text-queen-dark">
            <input
              type="checkbox"
              checked={syncToSquare}
              onChange={(e) => setSyncToSquare(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-queen-pink"
            />
            <span>Push changes to Square POS Customer Directory on save</span>
          </label>
        </section>

        <div className="space-y-3 rounded-none border border-queen-rose/35 bg-white p-6">
          <button
            type="submit"
            disabled={saving || deleting}
            className="w-full rounded-none bg-queen-pink px-6 py-3.5 font-display text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-queen-pink-dark disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>

          <Link
            href="/admin?section=customers"
            className="block w-full rounded-none border border-queen-rose/40 bg-queen-blush/40 px-6 py-3 text-center font-display text-xs font-bold uppercase tracking-wider text-queen-dark transition-colors hover:bg-queen-blush"
          >
            ← Back to Customers
          </Link>

          <div className="border-t border-queen-rose/25 pt-3">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                disabled={saving || deleting}
                className="w-full rounded-none border border-rose-300 bg-white px-6 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-60"
              >
                Delete Customer
              </button>
            ) : (
              <div className="space-y-2 border border-rose-200 bg-rose-50 p-3">
                <p className="text-xs font-medium text-rose-800">
                  Remove this customer from the directory? (Past orders are kept.)
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleDelete()}
                    disabled={deleting}
                    className="flex-1 rounded-none bg-rose-600 px-3 py-2 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-rose-700 disabled:opacity-60"
                  >
                    {deleting ? "Deleting..." : "Confirm Delete"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    disabled={deleting}
                    className="flex-1 rounded-none border border-queen-dark/20 bg-white px-3 py-2 font-display text-xs font-bold uppercase tracking-wider text-queen-dark hover:bg-queen-blush/40"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}

export default function AdminCustomerEditor({
  customerId,
}: {
  customerId: string;
}) {
  const { firebaseUser, loading, signOut } = useAuth();
  const [customer, setCustomer] = useState<CustomerDetail | null>(null);
  const [orders, setOrders] = useState<CustomerOrderSummary[]>([]);
  const [fetching, setFetching] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const isAdminUser = Boolean(
    firebaseUser?.email &&
      ADMIN_EMAILS.has(firebaseUser.email.toLowerCase()) &&
      firebaseUser.emailVerified
  );

  useEffect(() => {
    if (!isAdminUser || !firebaseUser) return;

    let active = true;
    const currentUser = firebaseUser;

    async function loadCustomer() {
      setFetching(true);
      setLoadError(null);
      try {
        const idToken = await currentUser.getIdToken();
        const res = await fetch(
          `/api/admin/customers/${encodeURIComponent(customerId)}`,
          {
            method: "GET",
            headers: { Authorization: `Bearer ${idToken}` },
          }
        );
        const data = await readJsonResponse<{
          customer?: CustomerDetail;
          orders?: CustomerOrderSummary[];
          error?: string;
        }>(res);
        if (!res.ok) {
          throw new Error(data.error || "Customer not found.");
        }
        if (active) {
          setCustomer(data.customer ?? null);
          setOrders(Array.isArray(data.orders) ? data.orders : []);
        }
      } catch (err) {
        if (active) {
          setLoadError(
            err instanceof Error ? err.message : "Failed to load customer."
          );
          setCustomer(null);
        }
      } finally {
        if (active) setFetching(false);
      }
    }

    void loadCustomer();
    return () => {
      active = false;
    };
  }, [customerId, isAdminUser, firebaseUser]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-8">
        <div className="h-64 w-full max-w-md animate-pulse bg-queen-blush/60" />
      </div>
    );
  }

  if (!isAdminUser || !firebaseUser) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-queen-blush/35 px-4 py-12 text-center">
        <div className="w-full max-w-md rounded-none border border-queen-rose/40 bg-white p-8 shadow-sm">
          <h1 className="font-display text-2xl font-extrabold text-queen-dark">
            Admin Sign In Required
          </h1>
          <p className="mt-2 text-sm text-queen-muted">
            Please sign in on the Admin page to edit customers.
          </p>
          <Link
            href="/admin"
            className="mt-6 inline-block rounded-none bg-queen-pink px-6 py-3 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-queen-pink-dark"
          >
            Go to Admin Sign In
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop Left Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        <div className="flex h-full flex-col bg-queen-dark text-white">
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-6">
            <span className="font-display text-lg font-extrabold uppercase tracking-wider text-queen-pink">
              Taco Queen
            </span>
          </div>

          <nav aria-label="Admin sidebar navigation" className="flex-1 py-4">
            <Link
              href="/admin?section=orders"
              className="flex w-full items-center gap-3 px-6 py-4 font-display text-xs font-bold uppercase tracking-wider text-white/80 transition-colors hover:bg-white/10 hover:text-white"
            >
              Orders
            </Link>
            <Link
              href="/admin?section=customers"
              className="flex w-full items-center gap-3 bg-queen-pink px-6 py-4 font-display text-xs font-bold uppercase tracking-wider text-white"
            >
              Customers
            </Link>
            <Link
              href="/admin?section=products"
              className="flex w-full items-center gap-3 px-6 py-4 font-display text-xs font-bold uppercase tracking-wider text-white/80 transition-colors hover:bg-white/10 hover:text-white"
            >
              Products
            </Link>
            <Link
              href="/admin?section=media"
              className="flex w-full items-center gap-3 px-6 py-4 font-display text-xs font-bold uppercase tracking-wider text-white/80 transition-colors hover:bg-white/10 hover:text-white"
            >
              Media
            </Link>
            <Link
              href="/admin?section=square"
              className="flex w-full items-center gap-3 px-6 py-4 font-display text-xs font-bold uppercase tracking-wider text-white/80 transition-colors hover:bg-white/10 hover:text-white"
            >
              Square Connection
            </Link>
          </nav>

          <div className="border-t border-white/10 p-5">
            <p className="truncate font-display text-xs font-bold uppercase tracking-wider text-queen-gold">
              Owner Account
            </p>
            <p className="mt-1 truncate text-xs text-white/75">
              {firebaseUser.email}
            </p>
            <button
              type="button"
              onClick={() => void signOut()}
              className="mt-4 w-full rounded-none border border-white/20 bg-white/5 px-4 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-white transition-colors hover:border-queen-pink hover:bg-queen-pink"
            >
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-queen-rose/30 bg-white px-4 sm:px-8">
          <div className="flex items-center gap-3">
            <Link
              href="/admin?section=customers"
              className="text-xs font-bold uppercase tracking-wider text-queen-pink hover:underline"
            >
              ← Customers
            </Link>
            <span className="text-queen-rose">/</span>
            <h1 className="truncate font-display text-lg font-extrabold tracking-tight text-queen-dark sm:text-xl">
              {fetching
                ? "Loading Customer..."
                : customer
                  ? `Edit ${customer.name}`
                  : "Customer Not Found"}
            </h1>
          </div>
          <span className="hidden text-xs font-medium text-queen-muted sm:inline">
            Taco Queen Admin
          </span>
        </header>

        <main className="flex-1 p-4 sm:p-8">
          {fetching ? (
            <div className="h-72 animate-pulse bg-queen-blush/50" />
          ) : !customer ? (
            <div className="rounded-none border border-queen-rose/35 bg-white p-10 text-center">
              <p className="font-display text-xl font-bold text-queen-dark">
                {loadError || "Customer not found"}
              </p>
              <Link
                href="/admin?section=customers"
                className="mt-5 inline-block rounded-none bg-queen-pink px-6 py-3 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-queen-pink-dark"
              >
                Back to Customers
              </Link>
            </div>
          ) : (
            <CustomerEditorForm
              key={`${customer.id}:${customer.updatedAtIso ?? ""}`}
              initialCustomer={customer}
              orders={orders}
              getIdToken={() => firebaseUser.getIdToken()}
              onUpdated={(next) => setCustomer(next)}
            />
          )}
        </main>
      </div>
    </div>
  );
}
