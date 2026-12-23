"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { deleteDoc, doc, serverTimestamp, setDoc } from "firebase/firestore";
import { formatFirebaseError, useAuth } from "@/components/AuthContext";
import { useProducts } from "@/components/ProductsContext";
import {
  MENU_CATEGORIES,
  MENU_ITEMS,
  type MenuCategoryId,
  type MenuItem,
} from "@/data/menu";
import { db } from "@/lib/firebase";

const ADMIN_EMAILS = new Set(["info@tacoqueens.com", "cgdiazv@gmail.com"]);

const AVAILABLE_PRODUCT_IMAGES = [
  "/products/tres-tacos.webp",
  "/products/taco-birria.webp",
  "/products/torta.webp",
  "/products/burrito.webp",
  "/products/quesadilla.webp",
  "/products/beef_burger.webp",
  "/products/chicken-sadwich.webp",
  "/products/sopes.webp",
  "/products/pink-fries.webp",
  "/products/corn.webp",
  "/products/corn-stick.webp",
  "/products/pink-horchata.webp",
  "/products/berry-drink.webp",
  "/products/churro-strawberry.webp",
  "/products/tres-leches.webp",
  "/products/chocoflan.webp",
  "/products/arroz-con-leche.webp",
  "/products/tacos-cilantro-onion-bistec-pink-1.webp",
  "/products/burrito-bistec-taco-queen.webp",
  "/products/chicken-quesadillas.webp",
  "/products/tortas-taco-queen.webp",
];

const INPUT_CLASS =
  "w-full rounded-none border border-queen-rose/60 bg-white px-4 py-3 text-base text-queen-dark placeholder:text-queen-muted/70 focus:border-queen-pink focus:outline-none focus:ring-1 focus:ring-queen-pink sm:text-sm";

const LABEL_CLASS =
  "mb-1.5 block font-display text-xs font-bold uppercase tracking-wider text-queen-dark";

interface OptionDraft {
  label: string;
  price: string;
}

function ProductEditorForm({
  product,
  hasOverride,
}: {
  product: MenuItem;
  hasOverride: boolean;
}) {
  const [name, setName] = useState(product.name);
  const [sku, setSku] = useState(product.sku);
  const [category, setCategory] = useState<MenuCategoryId>(product.category);
  const [price, setPrice] = useState(product.price.toFixed(2));
  const [description, setDescription] = useState(product.description);
  const [image, setImage] = useState(product.image);
  const [badge, setBadge] = useState(product.badge ?? "");
  const [featured, setFeatured] = useState(Boolean(product.featured));
  const [spicy, setSpicy] = useState(Boolean(product.spicy));
  const [popular, setPopular] = useState(Boolean(product.popular));
  const [optionGroupLabel, setOptionGroupLabel] = useState(
    product.optionGroupLabel ?? "Choose Meat"
  );
  const [options, setOptions] = useState<OptionDraft[]>(() =>
    (product.options ?? []).map((opt) => ({
      label: opt.label,
      price: opt.price.toFixed(2),
    }))
  );

  const [galleryImages, setGalleryImages] = useState<string[]>(
    AVAILABLE_PRODUCT_IMAGES
  );

  useEffect(() => {
    let active = true;
    fetch("/api/media", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { assets?: Array<{ url: string; folder: string }> } | null) => {
        if (!active || !data || !Array.isArray(data.assets)) return;
        const productUrls = data.assets
          .filter((a) => a.folder === "products")
          .map((a) => a.url);
        if (productUrls.length > 0) {
          setGalleryImages(productUrls);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const isDefaultItem = MENU_ITEMS.some((item) => item.id === product.id);

  function handleOptionChange(
    index: number,
    field: "label" | "price",
    value: string
  ) {
    setOptions((prev) =>
      prev.map((opt, idx) => (idx === index ? { ...opt, [field]: value } : opt))
    );
  }

  function handleAddOption() {
    setOptions((prev) => [...prev, { label: "", price: price || "10.00" }]);
  }

  function handleRemoveOption(index: number) {
    setOptions((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!db) return;

    const numericPrice = Number.parseFloat(price);
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setFeedback({
        type: "error",
        message: "Please enter a valid price greater than $0.",
      });
      return;
    }

    const parsedOptions = options
      .map((opt) => ({
        label: opt.label.trim(),
        price: Number.parseFloat(opt.price),
      }))
      .filter((opt) => opt.label.length > 0);

    if (
      parsedOptions.some((opt) => !Number.isFinite(opt.price) || opt.price <= 0)
    ) {
      setFeedback({
        type: "error",
        message: "Every meat option must have a valid price greater than $0.",
      });
      return;
    }

    setSaving(true);
    setFeedback(null);

    try {
      const payload: Record<string, unknown> = {
        id: product.id,
        sku: sku.trim(),
        name: name.trim(),
        category,
        price: Number(numericPrice.toFixed(2)),
        description: description.trim(),
        image: image.trim(),
        badge: badge.trim(),
        featured,
        spicy,
        popular,
        optionGroupLabel: parsedOptions.length > 0 ? optionGroupLabel.trim() : "",
        options: parsedOptions.map((opt) => ({
          label: opt.label,
          price: Number(opt.price.toFixed(2)),
        })),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, "products", product.id), payload);

      setFeedback({
        type: "success",
        message: `"${name.trim()}" saved and updated live across the menu.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message: formatFirebaseError(err),
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleResetDefault() {
    if (!db || !isDefaultItem) return;
    setSaving(true);
    setFeedback(null);
    try {
      await deleteDoc(doc(db, "products", product.id));
      setFeedback({
        type: "success",
        message: "Product restored to its default menu values.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message: formatFirebaseError(err),
      });
    } finally {
      setSaving(false);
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

        <section className="rounded-none border border-queen-rose/35 bg-white p-6 sm:p-8">
          <h2 className="font-display text-lg font-extrabold text-queen-dark">
            Product Information
          </h2>

          <div className="mt-5 space-y-4">
            <div>
              <label htmlFor="prod-name" className={LABEL_CLASS}>
                Product Name
              </label>
              <input
                id="prod-name"
                type="text"
                required
                maxLength={160}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prod-sku" className={LABEL_CLASS}>
                  SKU
                </label>
                <input
                  id="prod-sku"
                  type="text"
                  required
                  maxLength={40}
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>
              <div>
                <label htmlFor="prod-category" className={LABEL_CLASS}>
                  Category
                </label>
                <select
                  id="prod-category"
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as MenuCategoryId)
                  }
                  className={INPUT_CLASS}
                >
                  {MENU_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prod-price" className={LABEL_CLASS}>
                  Base Price ($)
                </label>
                <input
                  id="prod-price"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="1000"
                  required
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="prod-badge" className={LABEL_CLASS}>
                  Badge (Optional)
                </label>
                <input
                  id="prod-badge"
                  type="text"
                  maxLength={60}
                  value={badge}
                  onChange={(e) => setBadge(e.target.value)}
                  placeholder="e.g. Queen Favorite, Best Seller"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div>
              <label htmlFor="prod-desc" className={LABEL_CLASS}>
                Description
              </label>
              <textarea
                id="prod-desc"
                rows={4}
                maxLength={600}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="flex flex-wrap gap-6 border-t border-queen-rose/25 pt-4 text-sm text-queen-dark">
              <label className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={featured}
                  onChange={(e) => setFeatured(e.target.checked)}
                  className="h-4 w-4 accent-queen-pink"
                />
                Featured on Home
              </label>
              <label className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={popular}
                  onChange={(e) => setPopular(e.target.checked)}
                  className="h-4 w-4 accent-queen-pink"
                />
                Popular
              </label>
              <label className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={spicy}
                  onChange={(e) => setSpicy(e.target.checked)}
                  className="h-4 w-4 accent-queen-pink"
                />
                Spicy
              </label>
            </div>
          </div>
        </section>

        {/* Meat / Variant Options Editor */}
        <section className="rounded-none border border-queen-rose/35 bg-white p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-extrabold text-queen-dark">
                Meat / Variant Options
              </h2>
              <p className="mt-1 text-xs text-queen-muted">
                Leave empty for fixed-price items, or add meat choices with
                individual prices.
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddOption}
              className="rounded-none border border-queen-pink bg-queen-blush px-4 py-2 font-display text-xs font-bold uppercase tracking-wider text-queen-pink-dark transition-colors hover:bg-queen-pink hover:text-white"
            >
              + Add Option
            </button>
          </div>

          {options.length > 0 && (
            <div className="mt-5 space-y-4">
              <div>
                <label htmlFor="prod-opt-label" className={LABEL_CLASS}>
                  Option Group Heading
                </label>
                <input
                  id="prod-opt-label"
                  type="text"
                  maxLength={60}
                  value={optionGroupLabel}
                  onChange={(e) => setOptionGroupLabel(e.target.value)}
                  placeholder="Choose Meat"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="space-y-2.5">
                {options.map((opt, index) => (
                  <div
                    key={index}
                    className="grid grid-cols-12 items-center gap-2.5"
                  >
                    <div className="col-span-7">
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={opt.label}
                        onChange={(e) =>
                          handleOptionChange(index, "label", e.target.value)
                        }
                        placeholder="Meat name (e.g. Birria)"
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div className="col-span-3">
                      <input
                        type="number"
                        required
                        step="0.01"
                        min="0.01"
                        max="1000"
                        value={opt.price}
                        onChange={(e) =>
                          handleOptionChange(index, "price", e.target.value)
                        }
                        placeholder="11.00"
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div className="col-span-2 text-right">
                      <button
                        type="button"
                        onClick={() => handleRemoveOption(index)}
                        className="w-full rounded-none border border-rose-200 py-3 text-xs font-bold uppercase text-rose-700 transition-colors hover:bg-rose-50"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Right Column: Product Image & Save Actions */}
      <div className="space-y-6 xl:col-span-4">
        <section className="rounded-none border border-queen-rose/35 bg-white p-6">
          <h2 className="font-display text-lg font-extrabold text-queen-dark">
            Product Image
          </h2>

          <div className="relative mt-4 aspect-[4/3] w-full overflow-hidden border border-queen-rose/30 bg-queen-blush">
            <Image
              src={image || "/products/tres-tacos.webp"}
              alt={name || "Product preview"}
              fill
              sizes="(max-width: 1280px) 100vw, 33vw"
              className="object-cover"
            />
          </div>

          <div className="mt-4">
            <label htmlFor="prod-image" className={LABEL_CLASS}>
              Image Path
            </label>
            <input
              id="prod-image"
              type="text"
              required
              value={image}
              onChange={(e) => setImage(e.target.value)}
              className={`${INPUT_CLASS} font-mono text-xs`}
            />
          </div>

          <div className="mt-4">
            <p className={LABEL_CLASS}>Quick Pick From Gallery</p>
            <div className="grid grid-cols-5 gap-1.5">
              {galleryImages.map((imgPath) => {
                const isSelected = image === imgPath;
                return (
                  <button
                    key={imgPath}
                    type="button"
                    onClick={() => setImage(imgPath)}
                    aria-label={`Select image ${imgPath}`}
                    className={`relative aspect-square overflow-hidden border-2 transition-colors ${
                      isSelected
                        ? "border-queen-pink"
                        : "border-transparent hover:border-queen-rose"
                    }`}
                  >
                    <Image
                      src={imgPath}
                      alt=""
                      fill
                      unoptimized
                      sizes="64px"
                      className="object-cover"
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <div className="space-y-3 rounded-none border border-queen-rose/35 bg-white p-6">
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-none bg-queen-pink px-6 py-4 font-display text-sm font-bold uppercase tracking-wider text-white transition-colors hover:bg-queen-pink-dark disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>

          {hasOverride && isDefaultItem && (
            <button
              type="button"
              onClick={() => void handleResetDefault()}
              disabled={saving}
              className="w-full rounded-none border border-queen-dark/20 bg-white px-6 py-3 font-display text-xs font-bold uppercase tracking-wider text-queen-dark transition-colors hover:border-rose-500 hover:text-rose-700 disabled:opacity-60"
            >
              Reset to Default
            </button>
          )}

          <Link
            href="/admin?section=products"
            className="block w-full rounded-none border border-queen-rose/40 bg-queen-blush/40 px-6 py-3 text-center font-display text-xs font-bold uppercase tracking-wider text-queen-dark transition-colors hover:bg-queen-blush"
          >
            ← Back to Products
          </Link>
        </div>
      </div>
    </form>
  );
}

export default function AdminProductEditor({
  productId,
}: {
  productId: string;
}) {
  const { firebaseUser, loading, signOut } = useAuth();
  const { getProductById, overrideIds } = useProducts();

  const isAdminUser = Boolean(
    firebaseUser?.email &&
      ADMIN_EMAILS.has(firebaseUser.email.toLowerCase()) &&
      firebaseUser.emailVerified
  );

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-8">
        <div className="h-64 w-full max-w-md animate-pulse bg-queen-blush/60" />
      </div>
    );
  }

  if (!isAdminUser) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-queen-blush/35 px-4 py-12 text-center">
        <div className="w-full max-w-md rounded-none border border-queen-rose/40 bg-white p-8 shadow-sm">
          <h1 className="font-display text-2xl font-extrabold text-queen-dark">
            Admin Sign In Required
          </h1>
          <p className="mt-2 text-sm text-queen-muted">
            Please sign in on the Admin page to edit products.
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

  const product = getProductById(productId);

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
              className="flex w-full items-center gap-3 px-6 py-4 font-display text-xs font-bold uppercase tracking-wider text-white/80 transition-colors hover:bg-white/10 hover:text-white"
            >
              Customers
            </Link>
            <Link
              href="/admin?section=products"
              className="flex w-full items-center gap-3 bg-queen-pink px-6 py-4 font-display text-xs font-bold uppercase tracking-wider text-white"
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
              {firebaseUser?.email}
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
              href="/admin?section=products"
              className="text-xs font-bold uppercase tracking-wider text-queen-pink hover:underline"
            >
              ← Products
            </Link>
            <span className="text-queen-rose">/</span>
            <h1 className="truncate font-display text-lg font-extrabold tracking-tight text-queen-dark sm:text-xl">
              {product ? `Edit ${product.name}` : "Product Not Found"}
            </h1>
          </div>
          <span className="hidden text-xs font-medium text-queen-muted sm:inline">
            Taco Queen Admin
          </span>
        </header>

        <main className="flex-1 p-4 sm:p-8">
          {!product ? (
            <div className="rounded-none border border-queen-rose/35 bg-white p-10 text-center">
              <p className="font-display text-xl font-bold text-queen-dark">
                Product not found
              </p>
              <Link
                href="/admin?section=products"
                className="mt-5 inline-block rounded-none bg-queen-pink px-6 py-3 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-queen-pink-dark"
              >
                Back to Products
              </Link>
            </div>
          ) : (
            <ProductEditorForm
              key={`${product.id}:${overrideIds.has(product.id) ? "custom" : "default"}`}
              product={product}
              hasOverride={overrideIds.has(product.id)}
            />
          )}
        </main>
      </div>
    </div>
  );
}
