"use client";

import { useState } from "react";
import Link from "next/link";
import {
  formatFirebaseError,
  useAuth,
  type RecentOrder,
  type UserProfile,
} from "@/components/AuthContext";
import { useCart } from "@/components/CartContext";
import { formatPrice, MENU_ITEMS } from "@/data/menu";

type AuthMode = "login" | "register";
type AccountTab = "edit-account" | "recent-orders" | "addresses";

const INPUT_CLASS =
  "w-full rounded-none border border-queen-rose/60 bg-white px-4 py-3 text-base text-queen-dark placeholder:text-queen-muted/70 focus:border-queen-pink focus:outline-none focus:ring-1 focus:ring-queen-pink sm:text-sm";

const LABEL_CLASS =
  "mb-1.5 block font-display text-xs font-bold uppercase tracking-wider text-queen-dark";

function EditAccountPanel({ profile }: { profile: UserProfile }) {
  const { updateAccountProfile } = useAuth();

  const [editName, setEditName] = useState(profile.name);
  const [editPhone, setEditPhone] = useState(profile.phone);
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [profileStatus, setProfileStatus] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  async function handleSaveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setProfileStatus(null);
    setSaving(true);

    try {
      await updateAccountProfile({
        name: editName,
        phone: editPhone,
        newPassword: newPassword.trim() || undefined,
      });
      setNewPassword("");
      setProfileStatus({
        type: "success",
        message: "Your account details have been updated.",
      });
    } catch (err) {
      setProfileStatus({
        type: "error",
        message: formatFirebaseError(err),
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-none border border-queen-rose/35 bg-white p-6 sm:p-8">
      <h2 className="font-display text-2xl font-extrabold text-queen-dark">
        Edit Account
      </h2>
      <p className="mt-1 text-sm text-queen-muted">
        Update your contact information or change your password.
      </p>

      {profileStatus && (
        <div
          role="status"
          className={`mt-5 rounded-none border px-4 py-3 text-sm font-medium ${
            profileStatus.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {profileStatus.message}
        </div>
      )}

      <form onSubmit={handleSaveProfile} className="mt-6 space-y-4">
        <div>
          <label htmlFor="edit-name" className={LABEL_CLASS}>
            Full Name
          </label>
          <input
            id="edit-name"
            type="text"
            required
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="edit-email" className={LABEL_CLASS}>
              Email Address
            </label>
            <input
              id="edit-email"
              type="email"
              value={profile.email}
              disabled
              className={`${INPUT_CLASS} cursor-not-allowed bg-neutral-100 text-neutral-500`}
            />
          </div>
          <div>
            <label htmlFor="edit-phone" className={LABEL_CLASS}>
              Phone Number
            </label>
            <input
              id="edit-phone"
              type="tel"
              value={editPhone}
              onChange={(e) => setEditPhone(e.target.value)}
              placeholder="(346) 555-0142"
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div>
          <label htmlFor="edit-password" className={LABEL_CLASS}>
            New Password (Optional)
          </label>
          <input
            id="edit-password"
            type="password"
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Leave blank to keep current password"
            className={INPUT_CLASS}
          />
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-none bg-queen-pink px-8 py-3.5 font-display text-sm font-bold uppercase tracking-wider text-white transition-colors hover:bg-queen-pink-dark disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </section>
  );
}

export default function AccountPortal() {
  const { addItem } = useCart();
  const {
    profile,
    addresses,
    orders,
    loading,
    isConfigured,
    signInWithEmail,
    signInWithGoogle,
    registerWithEmail,
    sendPasswordReset,
    signOut,
    addAddress,
    removeAddress,
    setDefaultAddress,
  } = useAuth();

  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [activeTab, setActiveTab] = useState<AccountTab>("edit-account");

  // Login form state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authFeedback, setAuthFeedback] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);

  // Register form state
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirm, setRegConfirm] = useState("");

  // Address form state
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [addrLabel, setAddrLabel] = useState("Home");
  const [addrStreet, setAddrStreet] = useState("");
  const [addrApt, setAddrApt] = useState("");
  const [addrCity, setAddrCity] = useState("Houston");
  const [addrState, setAddrState] = useState("TX");
  const [addrZip, setAddrZip] = useState("");
  const [addrDefault, setAddrDefault] = useState(true);
  const [addrBusy, setAddrBusy] = useState(false);
  const [addrError, setAddrError] = useState<string | null>(null);

  async function handleLoginSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAuthFeedback(null);
    setAuthBusy(true);
    try {
      await signInWithEmail(loginEmail, loginPassword);
      setLoginPassword("");
      setActiveTab("edit-account");
    } catch (err) {
      setAuthFeedback({ type: "error", message: formatFirebaseError(err) });
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleGoogleSignIn() {
    setAuthFeedback(null);
    setAuthBusy(true);
    try {
      await signInWithGoogle();
      setActiveTab("edit-account");
    } catch (err) {
      setAuthFeedback({ type: "error", message: formatFirebaseError(err) });
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleForgotPassword() {
    if (!loginEmail.trim()) {
      setAuthFeedback({
        type: "error",
        message: "Enter your email address above first, then click Forgot Password.",
      });
      return;
    }
    setAuthFeedback(null);
    setAuthBusy(true);
    try {
      await sendPasswordReset(loginEmail);
      setAuthFeedback({
        type: "success",
        message: `Password reset email sent to ${loginEmail.trim()}.`,
      });
    } catch (err) {
      setAuthFeedback({ type: "error", message: formatFirebaseError(err) });
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleRegisterSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAuthFeedback(null);
    if (regPassword !== regConfirm) {
      setAuthFeedback({ type: "error", message: "Passwords do not match." });
      return;
    }

    setAuthBusy(true);
    try {
      await registerWithEmail({
        name: regName,
        email: regEmail,
        phone: regPhone,
        password: regPassword,
      });
      setRegPassword("");
      setRegConfirm("");
      setActiveTab("edit-account");
    } catch (err) {
      setAuthFeedback({ type: "error", message: formatFirebaseError(err) });
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignOut() {
    setAuthFeedback(null);
    try {
      await signOut();
      setAuthMode("login");
    } catch (err) {
      setAuthFeedback({ type: "error", message: formatFirebaseError(err) });
    }
  }

  async function handleAddAddress(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAddrError(null);
    setAddrBusy(true);
    try {
      await addAddress({
        label: addrLabel.trim() || "Address",
        street: addrStreet.trim(),
        apt: addrApt.trim() || undefined,
        city: addrCity.trim(),
        state: addrState.trim(),
        zipCode: addrZip.trim(),
        isDefault: addrDefault,
      });
      setAddrStreet("");
      setAddrApt("");
      setAddrZip("");
      setShowAddressForm(false);
    } catch (err) {
      setAddrError(formatFirebaseError(err));
    } finally {
      setAddrBusy(false);
    }
  }

  function handleReorder(order: RecentOrder) {
    for (const line of order.items) {
      const [baseId, optionLabel] = line.id.split("::");
      const menuMatch = MENU_ITEMS.find((m) => m.id === baseId);
      if (menuMatch) {
        const optionMatch = optionLabel
          ? menuMatch.options?.find((opt) => opt.label === optionLabel)
          : undefined;
        for (let i = 0; i < line.quantity; i += 1) {
          addItem(menuMatch, optionMatch);
        }
      }
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="h-96 animate-pulse rounded-none bg-queen-blush/60" />
      </div>
    );
  }

  // LOGGED OUT: Login / Register View
  if (!profile) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 sm:px-6 lg:px-8">
        {!isConfigured && (
          <div
            role="alert"
            className="mb-6 rounded-none border border-amber-300 bg-amber-50 px-5 py-4 text-sm text-amber-900"
          >
            <p className="font-display font-bold">
              Firebase configuration needed
            </p>
            <p className="mt-1">
              Copy <code>.env.local.example</code> to <code>.env.local</code>{" "}
              and add your Firebase project keys to activate sign-in and
              registration.
            </p>
          </div>
        )}

        <div className="rounded-none border border-queen-rose/40 bg-white shadow-sm">
          {/* Auth Mode Tabs */}
          <div
            role="tablist"
            className="grid grid-cols-2 border-b border-queen-rose/30"
          >
            <button
              type="button"
              role="tab"
              aria-selected={authMode === "login"}
              onClick={() => {
                setAuthMode("login");
                setAuthFeedback(null);
              }}
              className={`rounded-none py-4 font-display text-sm font-bold uppercase tracking-wider transition-colors ${
                authMode === "login"
                  ? "bg-queen-pink text-white"
                  : "bg-queen-blush/50 text-queen-dark hover:bg-queen-blush"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authMode === "register"}
              onClick={() => {
                setAuthMode("register");
                setAuthFeedback(null);
              }}
              className={`rounded-none py-4 font-display text-sm font-bold uppercase tracking-wider transition-colors ${
                authMode === "register"
                  ? "bg-queen-pink text-white"
                  : "bg-queen-blush/50 text-queen-dark hover:bg-queen-blush"
              }`}
            >
              Register
            </button>
          </div>

          <div className="p-6 sm:p-8">
            {authFeedback && (
              <div
                role="alert"
                className={`mb-5 rounded-none border px-4 py-3 text-sm font-medium ${
                  authFeedback.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-rose-200 bg-rose-50 text-rose-800"
                }`}
              >
                {authFeedback.message}
              </div>
            )}

            {authMode === "login" ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-extrabold text-queen-dark">
                    Welcome Back
                  </h2>
                  <p className="mt-1 text-sm text-queen-muted">
                    Sign in to view your recent orders, saved addresses, and
                    account settings.
                  </p>
                </div>

                <div>
                  <label htmlFor="login-email" className={LABEL_CLASS}>
                    Email Address
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="you@example.com"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label
                      htmlFor="login-password"
                      className="block font-display text-xs font-bold uppercase tracking-wider text-queen-dark"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={handleForgotPassword}
                      disabled={authBusy}
                      className="text-xs font-semibold text-queen-pink hover:text-queen-pink-dark hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <input
                    id="login-password"
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your password"
                    className={INPUT_CLASS}
                  />
                </div>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full rounded-none bg-queen-pink px-6 py-4 font-display text-sm font-bold uppercase tracking-wider text-white transition-colors hover:bg-queen-pink-dark disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {authBusy ? "Signing In..." : "Sign In"}
                </button>

                <div className="flex items-center gap-3 py-1">
                  <div className="h-px flex-1 bg-queen-rose/40" />
                  <span className="text-xs uppercase tracking-wider text-queen-muted">
                    or
                  </span>
                  <div className="h-px flex-1 bg-queen-rose/40" />
                </div>

                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={authBusy}
                  className="flex w-full items-center justify-center gap-3 rounded-none border border-queen-dark/20 bg-white px-6 py-3.5 font-display text-sm font-bold uppercase tracking-wider text-queen-dark transition-colors hover:border-queen-pink hover:text-queen-pink disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <svg
                    className="h-5 w-5 shrink-0"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96Z"
                    />
                  </svg>
                  Continue with Google
                </button>

                <p className="pt-2 text-center text-sm text-queen-muted">
                  New to Taco Queen?{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("register");
                      setAuthFeedback(null);
                    }}
                    className="font-semibold text-queen-pink underline underline-offset-4 hover:text-queen-pink-dark"
                  >
                    Create an account
                  </button>
                </p>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-extrabold text-queen-dark">
                    Create Your Account
                  </h2>
                  <p className="mt-1 text-sm text-queen-muted">
                    Save your addresses and track your Taco Queen pickup orders.
                  </p>
                </div>

                <div>
                  <label htmlFor="reg-name" className={LABEL_CLASS}>
                    Full Name
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Maria Lopez"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="reg-email" className={LABEL_CLASS}>
                      Email Address
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="you@example.com"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-phone" className={LABEL_CLASS}>
                      Phone Number
                    </label>
                    <input
                      id="reg-phone"
                      type="tel"
                      required
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="(346) 555-0142"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="reg-password" className={LABEL_CLASS}>
                      Password
                    </label>
                    <input
                      id="reg-password"
                      type="password"
                      required
                      minLength={6}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Min. 6 characters"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-confirm" className={LABEL_CLASS}>
                      Confirm Password
                    </label>
                    <input
                      id="reg-confirm"
                      type="password"
                      required
                      minLength={6}
                      value={regConfirm}
                      onChange={(e) => setRegConfirm(e.target.value)}
                      placeholder="Re-enter password"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full rounded-none bg-queen-pink px-6 py-4 font-display text-sm font-bold uppercase tracking-wider text-white transition-colors hover:bg-queen-pink-dark disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {authBusy ? "Creating Account..." : "Create Account"}
                </button>

                <p className="pt-2 text-center text-sm text-queen-muted">
                  Already registered?{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("login");
                      setAuthFeedback(null);
                    }}
                    className="font-semibold text-queen-pink underline underline-offset-4 hover:text-queen-pink-dark"
                  >
                    Sign in here
                  </button>
                </p>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  // LOGGED IN: My Taco Queen Account Dashboard
  const SUBMENU_ITEMS: { id: AccountTab; label: string }[] = [
    { id: "edit-account", label: "Edit Account" },
    { id: "recent-orders", label: "Recent Orders" },
    { id: "addresses", label: "Addresses" },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="mb-8 font-display text-3xl font-extrabold tracking-tight text-queen-dark sm:text-4xl">
        My Taco Queen
      </h1>
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Account Submenu Sidebar */}
        <aside className="lg:col-span-3">
          <div className="rounded-none border border-queen-rose/35 bg-white">
            <div className="border-b border-queen-rose/25 bg-queen-blush/40 px-5 py-4">
              <p className="truncate font-display text-base font-extrabold text-queen-dark">
                {profile.name}
              </p>
              <p className="truncate text-xs text-queen-muted">
                {profile.email}
              </p>
            </div>

            <nav aria-label="Account navigation" className="flex flex-col">
              {SUBMENU_ITEMS.map((item) => {
                const isSelected = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`border-b border-queen-rose/20 px-5 py-4 text-left font-display text-sm font-bold uppercase tracking-wider transition-colors ${
                      isSelected
                        ? "bg-queen-pink text-white"
                        : "bg-white text-queen-dark hover:bg-queen-blush/50 hover:text-queen-pink"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={handleSignOut}
                className="px-5 py-4 text-left font-display text-sm font-bold uppercase tracking-wider text-queen-muted transition-colors hover:bg-rose-50 hover:text-rose-700"
              >
                Sign Out
              </button>
            </nav>
          </div>
        </aside>

        {/* Main Content Panel */}
        <div className="lg:col-span-9">
          {/* EDIT ACCOUNT */}
          {activeTab === "edit-account" && (
            <EditAccountPanel
              key={`${profile.uid}:${profile.name}:${profile.phone}`}
              profile={profile}
            />
          )}

          {/* RECENT ORDERS */}
          {activeTab === "recent-orders" && (
            <section className="rounded-none border border-queen-rose/35 bg-white p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-extrabold text-queen-dark">
                    Recent Orders
                  </h2>
                  <p className="mt-1 text-sm text-queen-muted">
                    Review your past Taco Queen orders and reorder favorites in
                    one click.
                  </p>
                </div>
                <Link
                  href="/menu"
                  className="w-full rounded-none bg-queen-pink px-5 py-3 text-center font-display text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-queen-pink-dark sm:w-auto"
                >
                  Order Now
                </Link>
              </div>

              {orders.length === 0 ? (
                <div className="mt-6 border border-dashed border-queen-rose/60 bg-queen-blush/30 px-6 py-12 text-center">
                  <p className="font-display text-base font-bold text-queen-dark">
                    No recent orders yet
                  </p>
                  <p className="mt-1 text-sm text-queen-muted">
                    Orders you place while signed in will appear here
                    automatically.
                  </p>
                  <Link
                    href="/menu"
                    className="mt-5 inline-flex w-full justify-center rounded-none bg-queen-pink px-6 py-3 font-display text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-queen-pink-dark sm:w-auto"
                  >
                    Explore Menu
                  </Link>
                </div>
              ) : (
                <div className="mt-6 space-y-4">
                  {orders.map((order) => (
                    <article
                      key={order.id}
                      className="rounded-none border border-queen-rose/35 p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-queen-rose/25 pb-3">
                        <div>
                          <p className="font-display text-sm font-extrabold text-queen-dark">
                            Order {order.reference}
                          </p>
                          <p className="text-xs text-queen-muted">
                            {order.date}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="rounded-none bg-queen-blush px-3 py-1 text-xs font-bold uppercase tracking-wide text-queen-pink-dark">
                            {order.status}
                          </span>
                          <span className="font-display text-base font-extrabold text-queen-dark">
                            {formatPrice(order.total)}
                          </span>
                        </div>
                      </div>

                      <ul className="mt-3 space-y-1.5 text-sm text-queen-muted">
                        {order.items.map((item) => (
                          <li
                            key={`${order.id}-${item.id}`}
                            className="flex justify-between"
                          >
                            <span>
                              {item.quantity} × {item.name}
                            </span>
                            <span className="font-medium text-queen-dark">
                              {formatPrice(item.price * item.quantity)}
                            </span>
                          </li>
                        ))}
                      </ul>

                      {order.notes && (
                        <p className="mt-3 text-xs italic text-queen-muted">
                          Notes: {order.notes}
                        </p>
                      )}

                      <div className="mt-4 pt-2">
                        <button
                          type="button"
                          onClick={() => handleReorder(order)}
                          className="w-full rounded-none border border-queen-pink px-4 py-2 font-display text-xs font-bold uppercase tracking-wider text-queen-pink-dark transition-colors hover:bg-queen-pink hover:text-white sm:w-auto"
                        >
                          Reorder Items
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* ADDRESSES */}
          {activeTab === "addresses" && (
            <section className="rounded-none border border-queen-rose/35 bg-white p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-extrabold text-queen-dark">
                    Addresses
                  </h2>
                  <p className="mt-1 text-sm text-queen-muted">
                    Manage your saved addresses for faster catering and order
                    requests.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAddrError(null);
                    setShowAddressForm((prev) => !prev);
                  }}
                  className="w-full rounded-none bg-queen-pink px-5 py-3 font-display text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-queen-pink-dark sm:w-auto"
                >
                  {showAddressForm ? "Cancel" : "+ Add Address"}
                </button>
              </div>

              {addrError && (
                <div
                  role="alert"
                  className="mt-4 rounded-none border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
                >
                  {addrError}
                </div>
              )}

              {showAddressForm && (
                <form
                  onSubmit={handleAddAddress}
                  className="mt-6 space-y-4 border border-queen-rose/35 bg-queen-blush/30 p-5"
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="addr-label" className={LABEL_CLASS}>
                        Label
                      </label>
                      <input
                        id="addr-label"
                        type="text"
                        required
                        value={addrLabel}
                        onChange={(e) => setAddrLabel(e.target.value)}
                        placeholder="Home, Work, Event Venue..."
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor="addr-street" className={LABEL_CLASS}>
                        Street Address
                      </label>
                      <input
                        id="addr-street"
                        type="text"
                        required
                        value={addrStreet}
                        onChange={(e) => setAddrStreet(e.target.value)}
                        placeholder="1234 Main St"
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-4">
                    <div>
                      <label htmlFor="addr-apt" className={LABEL_CLASS}>
                        Apt / Suite
                      </label>
                      <input
                        id="addr-apt"
                        type="text"
                        value={addrApt}
                        onChange={(e) => setAddrApt(e.target.value)}
                        placeholder="Optional"
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor="addr-city" className={LABEL_CLASS}>
                        City
                      </label>
                      <input
                        id="addr-city"
                        type="text"
                        required
                        value={addrCity}
                        onChange={(e) => setAddrCity(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor="addr-state" className={LABEL_CLASS}>
                        State
                      </label>
                      <input
                        id="addr-state"
                        type="text"
                        required
                        value={addrState}
                        onChange={(e) => setAddrState(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor="addr-zip" className={LABEL_CLASS}>
                        Zip Code
                      </label>
                      <input
                        id="addr-zip"
                        type="text"
                        required
                        value={addrZip}
                        onChange={(e) => setAddrZip(e.target.value)}
                        placeholder="77001"
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-sm text-queen-dark">
                    <input
                      type="checkbox"
                      checked={addrDefault}
                      onChange={(e) => setAddrDefault(e.target.checked)}
                      className="h-4 w-4 accent-queen-pink"
                    />
                    Set as default address
                  </label>

                  <button
                    type="submit"
                    disabled={addrBusy}
                    className="w-full rounded-none bg-queen-pink px-6 py-3 font-display text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-queen-pink-dark disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                  >
                    {addrBusy ? "Saving..." : "Save Address"}
                  </button>
                </form>
              )}

              {addresses.length === 0 ? (
                <div className="mt-6 border border-dashed border-queen-rose/60 bg-queen-blush/30 px-6 py-12 text-center">
                  <p className="font-display text-base font-bold text-queen-dark">
                    No saved addresses yet
                  </p>
                  <p className="mt-1 text-sm text-queen-muted">
                    Add your home, office, or event venue address to save time
                    on future orders.
                  </p>
                </div>
              ) : (
                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  {addresses.map((address) => (
                    <div
                      key={address.id}
                      className="flex flex-col justify-between rounded-none border border-queen-rose/40 p-5"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display text-sm font-extrabold uppercase tracking-wide text-queen-dark">
                            {address.label}
                          </h3>
                          {address.isDefault && (
                            <span className="rounded-none bg-queen-blush px-2.5 py-0.5 text-[11px] font-bold uppercase text-queen-pink-dark">
                              Default
                            </span>
                          )}
                        </div>
                        <p className="mt-2 text-sm text-queen-muted">
                          {address.street}
                          {address.apt ? `, ${address.apt}` : ""}
                        </p>
                        <p className="text-sm text-queen-muted">
                          {address.city}, {address.state} {address.zipCode}
                        </p>
                      </div>

                      <div className="mt-4 flex items-center gap-4 border-t border-queen-rose/20 pt-3 text-xs font-semibold">
                        {!address.isDefault && (
                          <button
                            type="button"
                            onClick={() => void setDefaultAddress(address.id)}
                            className="text-queen-pink-dark hover:underline"
                          >
                            Set Default
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void removeAddress(address.id)}
                          className="text-queen-muted hover:text-rose-700 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
