"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { sendEmailVerification } from "firebase/auth";
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from "firebase/firestore";
import AdminMediaLibrary from "@/components/AdminMediaLibrary";
import {
  formatFirebaseError,
  useAuth,
  type OrderLineItem,
  type OrderStatus,
} from "@/components/AuthContext";
import { useProducts } from "@/components/ProductsContext";
import {
  formatPrice,
  MENU_CATEGORIES,
  type MenuCategoryId,
  type MenuItem,
} from "@/data/menu";
import { db } from "@/lib/firebase";

const ADMIN_EMAILS = new Set(["info@tacoqueens.com", "cgdiazv@gmail.com"]);

type AdminSection = "orders" | "customers" | "products" | "media" | "square";
type StatusFilter = "All" | OrderStatus;
type CustomerSourceFilter = "all" | "website" | "square_pos" | "both";
type ProductCategoryFilter = "all" | MenuCategoryId;

interface AdminCustomer {
  id: string;
  name: string;
  email: string;
  phone: string;
  userId: string;
  squareCustomerId: string;
  source: "website" | "square_pos" | "both";
  orderCount: number;
  totalSpent: number;
  notes: string;
  lastOrderFormatted: string;
  updatedFormatted: string;
}

interface AdminCustomerApiItem {
  id: string;
  name: string;
  email: string;
  phone: string;
  userId: string;
  squareCustomerId: string;
  source: "website" | "square_pos" | "both";
  orderCount: number;
  totalSpent: number;
  notes: string;
  lastOrderAtIso: string | null;
  updatedAtIso: string | null;
}

function formatIsoDate(iso: string | null | undefined): string {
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

function mapApiCustomer(c: AdminCustomerApiItem): AdminCustomer {
  return {
    id: c.id,
    name: c.name || "Guest",
    email: c.email || "",
    phone: c.phone || "",
    userId: c.userId || "",
    squareCustomerId: c.squareCustomerId || "",
    source:
      c.source === "square_pos" || c.source === "both" ? c.source : "website",
    orderCount: typeof c.orderCount === "number" ? c.orderCount : 0,
    totalSpent: typeof c.totalSpent === "number" ? c.totalSpent : 0,
    notes: c.notes || "",
    lastOrderFormatted: formatIsoDate(c.lastOrderAtIso),
    updatedFormatted: formatIsoDate(c.updatedAtIso),
  };
}

async function readJsonResponse<T>(response: Response): Promise<T> {
  const raw = await response.text();
  if (!raw.trim()) {
    throw new Error(
      `Server returned HTTP ${response.status} with an empty response. Check Vercel/server logs or redeploy.`
    );
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new Error(
      `Server returned HTTP ${response.status} (non-JSON response).`
    );
  }
}

interface AdminOrder {
  id: string;
  reference: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  fulfillment: "pickup" | "delivery";
  timing: string;
  deliveryAddress?: string;
  paymentMethod: "counter" | "card";
  paymentMethodTitle?: string;
  paymentStatus?: string;
  receiptUrl?: string;
  squarePaymentId?: string;
  shippingMethodTitle?: string;
  status: OrderStatus;
  items: OrderLineItem[];
  subtotal: number;
  tax: number;
  deliveryFee: number;
  tip: number;
  cartDiscountAmount?: number;
  discountAmount?: number;
  refundAmount?: number;
  couponCode?: string;
  total: number;
  notes?: string;
  userId?: string;
  billingCompany?: string;
  billingFullAddress?: string;
  shippingFullAddress?: string;
  dateFormatted: string;
}

interface SquareSettings {
  connected: boolean;
  environment: "sandbox" | "production";
  applicationId: string;
  locationId: string;
  merchantName: string;
  syncOrders: boolean;
  acceptOnlinePayments: boolean;
}

interface DiscoveredLocation {
  id: string;
  name: string;
  status: string;
  city: string;
  state: string;
}

const DEFAULT_SQUARE_SETTINGS: SquareSettings = {
  connected: false,
  environment: "sandbox",
  applicationId: "",
  locationId: "",
  merchantName: "Taco Queen",
  syncOrders: true,
  acceptOnlinePayments: true,
};

const ORDER_STATUSES: OrderStatus[] = [
  "Preparing",
  "Ready for Pickup",
  "Completed",
  "Cancelled",
];

const INPUT_CLASS =
  "w-full rounded-none border border-queen-rose/60 bg-white px-4 py-3 text-base text-queen-dark placeholder:text-queen-muted/70 focus:border-queen-pink focus:outline-none focus:ring-1 focus:ring-queen-pink sm:text-sm";

const LABEL_CLASS =
  "mb-1.5 block font-display text-xs font-bold uppercase tracking-wider text-queen-dark";

function formatOrderDate(ts: Timestamp | undefined): string {
  if (!ts) return "Just now";
  try {
    return ts.toDate().toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "Just now";
  }
}

function getStatusClasses(status: OrderStatus): string {
  switch (status) {
    case "Preparing":
      return "border-amber-300 bg-amber-50 text-amber-900";
    case "Ready for Pickup":
      return "border-queen-pink bg-queen-blush text-queen-pink-dark";
    case "Completed":
      return "border-emerald-300 bg-emerald-50 text-emerald-900";
    case "Cancelled":
      return "border-neutral-300 bg-neutral-100 text-neutral-600";
  }
}

function formatItemPriceDisplay(item: MenuItem): string {
  if (!item.options || item.options.length === 0) {
    return formatPrice(item.price);
  }
  const prices = item.options.map((o) => o.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max
    ? formatPrice(min)
    : `${formatPrice(min)} – ${formatPrice(max)}`;
}

function getCategoryName(categoryId: MenuCategoryId): string {
  return (
    MENU_CATEGORIES.find((cat) => cat.id === categoryId)?.name ?? categoryId
  );
}

function getInitialSquareCallback(): {
  section: AdminSection;
  feedback: { type: "success" | "error"; message: string } | null;
  connectedSettings: SquareSettings | null;
} {
  if (typeof window === "undefined") {
    return { section: "orders", feedback: null, connectedSettings: null };
  }
  const params = new URLSearchParams(window.location.search);
  const rawSection = params.get("section");
  const section: AdminSection =
    rawSection === "square"
      ? "square"
      : rawSection === "customers"
        ? "customers"
        : rawSection === "products"
          ? "products"
          : rawSection === "media"
            ? "media"
            : "orders";
  const squareResult = params.get("square");

  if (squareResult === "connected") {
    const envParam =
      params.get("env") === "production" ? "production" : "sandbox";
    const appIdParam = params.get("appId") || "";
    const locationIdParam = params.get("locationId") || "";
    const merchantParam = params.get("merchant") || "Taco Queen";
    return {
      section: "square",
      connectedSettings: {
        connected: true,
        environment: envParam,
        applicationId: appIdParam,
        locationId: locationIdParam,
        merchantName: merchantParam,
        syncOrders: true,
        acceptOnlinePayments: true,
      },
      feedback: {
        type: "success",
        message: `Connected to Square (${envParam}) as ${merchantParam}${locationIdParam ? ` · Location ${locationIdParam}` : ""}.`,
      },
    };
  }

  if (squareResult === "error") {
    return {
      section: "square",
      connectedSettings: null,
      feedback: {
        type: "error",
        message:
          params.get("message") || "Square connection could not be completed.",
      },
    };
  }

  return { section, feedback: null, connectedSettings: null };
}

export default function AdminDashboard() {
  const { products } = useProducts();
  const {
    firebaseUser,
    profile,
    loading,
    isConfigured,
    signInWithEmail,
    signOut,
  } = useAuth();

  const [initialOAuth] = useState(getInitialSquareCallback);
  const [activeSection, setActiveSection] = useState<AdminSection>(
    initialOAuth.section
  );
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Admin Login Form
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);

  // Orders Table State
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [ordersRefreshKey, setOrdersRefreshKey] = useState(0);

  // Customers Table State
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [customersLoading, setCustomersLoading] = useState(true);
  const [customersError, setCustomersError] = useState<string | null>(null);
  const [customerSourceFilter, setCustomerSourceFilter] =
    useState<CustomerSourceFilter>("all");
  const [customerSearchQuery, setCustomerSearchQuery] = useState("");
  const [customersSyncing, setCustomersSyncing] = useState(false);
  const [customersBackfilling, setCustomersBackfilling] = useState(false);
  const [customersFeedback, setCustomersFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [customersRefreshKey, setCustomersRefreshKey] = useState(0);

  // Products Table State
  const [productCategoryFilter, setProductCategoryFilter] =
    useState<ProductCategoryFilter>("all");
  const [productSearchQuery, setProductSearchQuery] = useState("");
  const [mediaCount, setMediaCount] = useState<number | null>(null);

  // Square Integration State
  const [squareSettings, setSquareSettings] = useState<SquareSettings>(
    initialOAuth.connectedSettings ?? DEFAULT_SQUARE_SETTINGS
  );
  const [squareSaving, setSquareSaving] = useState(false);
  const [squareTesting, setSquareTesting] = useState(false);
  const [discoveredLocations, setDiscoveredLocations] = useState<
    DiscoveredLocation[]
  >([]);
  const [squareFeedback, setSquareFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(initialOAuth.feedback);

  const isMatchingAdminEmail = Boolean(
    firebaseUser?.email && ADMIN_EMAILS.has(firebaseUser.email.toLowerCase())
  );
  const isAdminUser = Boolean(isMatchingAdminEmail && firebaseUser?.emailVerified);

  useEffect(() => {
    if (!db || !isAdminUser || !firebaseUser) {
      return;
    }

    const activeDb = db;
    const activeUser = firebaseUser;
    let isMounted = true;
    let unsubOrders: (() => void) | null = null;
    let unsubCustomers: (() => void) | null = null;
    let unsubSquare: (() => void) | null = null;

    async function subscribeAdminData() {
      // Force-refresh the ID token so newly verified emails and admin custom
      // claims are immediately present in request.auth.token for Firestore rules.
      try {
        await activeUser.getIdToken(true);
      } catch {
        // Proceed with existing token if offline
      }

      if (!isMounted) return;

      const ordersQuery = query(
        collection(activeDb, "orders"),
        orderBy("createdAt", "desc")
      );

      unsubOrders = onSnapshot(
        ordersQuery,
        (snapshot) => {
          if (!isMounted) return;
          const parsed: AdminOrder[] = snapshot.docs.map((docSnap) => {
            const d = docSnap.data();
            const rawStatus = String(d.status ?? "Preparing");
            const status: OrderStatus =
              rawStatus === "Ready for Pickup" ||
              rawStatus === "Completed" ||
              rawStatus === "Cancelled"
                ? rawStatus
                : "Preparing";

            const billingParts = [
              typeof d.billingAddress === "string" ? d.billingAddress : "",
              [
                typeof d.billingCity === "string" ? d.billingCity : "",
                typeof d.billingState === "string" ? d.billingState : "",
              ]
                .filter(Boolean)
                .join(", "),
              typeof d.billingPostcode === "string" ? d.billingPostcode : "",
              typeof d.billingCountry === "string" ? d.billingCountry : "",
            ].filter(Boolean);

            const shippingParts = [
              typeof d.shippingAddress === "string" ? d.shippingAddress : "",
              [
                typeof d.shippingCity === "string" ? d.shippingCity : "",
                typeof d.shippingState === "string" ? d.shippingState : "",
              ]
                .filter(Boolean)
                .join(", "),
              typeof d.shippingPostcode === "string" ? d.shippingPostcode : "",
              typeof d.shippingCountry === "string" ? d.shippingCountry : "",
            ].filter(Boolean);

            return {
              id: docSnap.id,
              reference: String(d.reference ?? docSnap.id),
              customerName: String(d.customerName ?? "Guest"),
              customerEmail: String(d.customerEmail ?? ""),
              customerPhone: String(d.customerPhone ?? ""),
              fulfillment: d.fulfillment === "delivery" ? "delivery" : "pickup",
              timing: String(d.timing ?? "ASAP"),
              deliveryAddress:
                typeof d.deliveryAddress === "string" && d.deliveryAddress
                  ? d.deliveryAddress
                  : undefined,
              paymentMethod: d.paymentMethod === "card" ? "card" : "counter",
              paymentMethodTitle:
                typeof d.paymentMethodTitle === "string" && d.paymentMethodTitle
                  ? d.paymentMethodTitle
                  : undefined,
              paymentStatus:
                typeof d.paymentStatus === "string" && d.paymentStatus
                  ? d.paymentStatus
                  : undefined,
              receiptUrl:
                typeof d.receiptUrl === "string" && d.receiptUrl
                  ? d.receiptUrl
                  : undefined,
              squarePaymentId:
                typeof d.squarePaymentId === "string" && d.squarePaymentId
                  ? d.squarePaymentId
                  : undefined,
              shippingMethodTitle:
                typeof d.shippingMethodTitle === "string" &&
                d.shippingMethodTitle
                  ? d.shippingMethodTitle
                  : undefined,
              status,
              items: Array.isArray(d.items)
                ? (d.items as OrderLineItem[])
                : [],
              subtotal: typeof d.subtotal === "number" ? d.subtotal : 0,
              tax: typeof d.tax === "number" ? d.tax : 0,
              deliveryFee:
                typeof d.deliveryFee === "number" ? d.deliveryFee : 0,
              tip: typeof d.tip === "number" ? d.tip : 0,
              cartDiscountAmount:
                typeof d.cartDiscountAmount === "number" &&
                d.cartDiscountAmount > 0
                  ? d.cartDiscountAmount
                  : undefined,
              discountAmount:
                typeof d.discountAmount === "number" && d.discountAmount > 0
                  ? d.discountAmount
                  : undefined,
              refundAmount:
                typeof d.refundAmount === "number" && d.refundAmount > 0
                  ? d.refundAmount
                  : undefined,
              couponCode:
                typeof d.couponCode === "string" && d.couponCode
                  ? d.couponCode
                  : undefined,
              total: typeof d.total === "number" ? d.total : 0,
              notes:
                typeof d.notes === "string" && d.notes ? d.notes : undefined,
              userId:
                typeof d.userId === "string" && d.userId ? d.userId : undefined,
              billingCompany:
                typeof d.billingCompany === "string" && d.billingCompany
                  ? d.billingCompany
                  : undefined,
              billingFullAddress:
                billingParts.length > 0 ? billingParts.join(" · ") : undefined,
              shippingFullAddress:
                shippingParts.length > 0
                  ? shippingParts.join(" · ")
                  : undefined,
              dateFormatted: formatOrderDate(
                d.createdAt as Timestamp | undefined
              ),
            };
          });
          setOrders(parsed);
          setOrdersError(null);
          setOrdersLoading(false);
        },
        (err) => {
          if (!isMounted) return;
          setOrdersError(formatFirebaseError(err));
          setOrdersLoading(false);
        }
      );

      // Load customers via server-side Admin SDK endpoint (works even before
      // Firestore client rules are re-published) and also attach live snapshot.
      let loadedCustomersFromApi = false;
      try {
        const idToken = await activeUser.getIdToken();
        const res = await fetch("/api/admin/customers", {
          method: "GET",
          headers: { Authorization: `Bearer ${idToken}` },
        });
        const payload = await readJsonResponse<{
          customers?: AdminCustomerApiItem[];
          error?: string;
        }>(res);
        if (!res.ok) {
          throw new Error(payload.error || "Failed to load customers.");
        }
        if (isMounted && Array.isArray(payload.customers)) {
          setCustomers(payload.customers.map(mapApiCustomer));
          setCustomersError(null);
          setCustomersLoading(false);
          loadedCustomersFromApi = true;
        }
      } catch (err) {
        if (isMounted) {
          setCustomersError(
            err instanceof Error ? err.message : "Failed to load customers."
          );
          setCustomersLoading(false);
        }
      }

      if (!isMounted) return;

      const customersQuery = query(
        collection(activeDb, "customers"),
        orderBy("updatedAt", "desc")
      );

      unsubCustomers = onSnapshot(
        customersQuery,
        (snapshot) => {
          if (!isMounted) return;
          const parsed: AdminCustomer[] = snapshot.docs.map((docSnap) => {
            const d = docSnap.data();
            const rawSource = String(d.source ?? "website");
            const source: AdminCustomer["source"] =
              rawSource === "square_pos" || rawSource === "both"
                ? rawSource
                : "website";

            return {
              id: docSnap.id,
              name:
                typeof d.name === "string" && d.name.trim()
                  ? d.name.trim()
                  : "Guest",
              email: typeof d.email === "string" ? d.email : "",
              phone: typeof d.phone === "string" ? d.phone : "",
              userId: typeof d.userId === "string" ? d.userId : "",
              squareCustomerId:
                typeof d.squareCustomerId === "string"
                  ? d.squareCustomerId
                  : "",
              source,
              orderCount:
                typeof d.orderCount === "number" &&
                Number.isFinite(d.orderCount)
                  ? d.orderCount
                  : 0,
              totalSpent:
                typeof d.totalSpent === "number" &&
                Number.isFinite(d.totalSpent)
                  ? d.totalSpent
                  : 0,
              notes: typeof d.notes === "string" ? d.notes : "",
              lastOrderFormatted: d.lastOrderAt
                ? formatOrderDate(d.lastOrderAt as Timestamp)
                : "—",
              updatedFormatted: formatOrderDate(
                d.updatedAt as Timestamp | undefined
              ),
            };
          });
          setCustomers(parsed);
          setCustomersError(null);
          setCustomersLoading(false);
        },
        (err) => {
          if (!isMounted) return;
          // If server API already loaded customers cleanly, don't clobber with
          // a client-side permission error while Firestore rules propagate.
          if (!loadedCustomersFromApi) {
            setCustomersError(formatFirebaseError(err));
            setCustomersLoading(false);
          }
        }
      );

      unsubSquare = onSnapshot(
        doc(activeDb, "settings", "square"),
        (snapshot) => {
          if (!isMounted) return;
          if (snapshot.exists()) {
            const d = snapshot.data();
            setSquareSettings({
              connected: Boolean(d.connected),
              environment:
                d.environment === "production" ? "production" : "sandbox",
              applicationId:
                typeof d.applicationId === "string" ? d.applicationId : "",
              locationId:
                typeof d.locationId === "string" ? d.locationId : "",
              merchantName:
                typeof d.merchantName === "string" && d.merchantName
                  ? d.merchantName
                  : "Taco Queen",
              syncOrders: Boolean(d.syncOrders),
              acceptOnlinePayments: Boolean(d.acceptOnlinePayments),
            });
          }
        },
        () => {
          // Ignore transient permission errors on sign-out
        }
      );

      // Persist OAuth callback result to Firestore and clean URL query params
      if (initialOAuth.connectedSettings) {
        void setDoc(doc(activeDb, "settings", "square"), {
          ...initialOAuth.connectedSettings,
          updatedAt: serverTimestamp(),
        });
      }
      if (window.location.search) {
        window.history.replaceState({}, "", "/admin");
      }
    }

    void subscribeAdminData();

    return () => {
      isMounted = false;
      if (unsubOrders) unsubOrders();
      if (unsubCustomers) unsubCustomers();
      if (unsubSquare) unsubSquare();
    };
  }, [
    isAdminUser,
    firebaseUser,
    initialOAuth.connectedSettings,
    ordersRefreshKey,
    customersRefreshKey,
  ]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      const matchesStatus =
        statusFilter === "All" || order.status === statusFilter;
      const matchesQuery =
        !q ||
        order.reference.toLowerCase().includes(q) ||
        order.customerName.toLowerCase().includes(q) ||
        order.customerEmail.toLowerCase().includes(q) ||
        order.customerPhone.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [orders, statusFilter, searchQuery]);

  const filteredProducts = useMemo(() => {
    const q = productSearchQuery.trim().toLowerCase();
    return products.filter((item) => {
      const matchesCat =
        productCategoryFilter === "all" ||
        item.category === productCategoryFilter;
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        getCategoryName(item.category).toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [products, productCategoryFilter, productSearchQuery]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearchQuery.trim().toLowerCase();
    return customers.filter((customer) => {
      const matchesSource =
        customerSourceFilter === "all" ||
        customer.source === customerSourceFilter;
      const matchesQuery =
        !q ||
        customer.name.toLowerCase().includes(q) ||
        customer.email.toLowerCase().includes(q) ||
        customer.phone.toLowerCase().includes(q) ||
        customer.squareCustomerId.toLowerCase().includes(q);
      return matchesSource && matchesQuery;
    });
  }, [customers, customerSourceFilter, customerSearchQuery]);

  const customerStats = useMemo(() => {
    const squareSynced = customers.filter((c) =>
      Boolean(c.squareCustomerId)
    ).length;
    const website = customers.filter(
      (c) => c.source === "website" || c.source === "both"
    ).length;
    const squarePos = customers.filter(
      (c) => c.source === "square_pos" || c.source === "both"
    ).length;
    return { total: customers.length, squareSynced, website, squarePos };
  }, [customers]);

  const stats = useMemo(() => {
    const preparing = orders.filter((o) => o.status === "Preparing").length;
    const completed = orders.filter((o) => o.status === "Completed").length;
    const revenue = orders
      .filter((o) => o.status !== "Cancelled")
      .reduce((sum, o) => sum + o.total, 0);
    return { total: orders.length, preparing, completed, revenue };
  }, [orders]);

  async function handleAdminLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signInWithEmail(loginEmail, loginPassword);
      setLoginPassword("");
    } catch (err) {
      setAuthError(formatFirebaseError(err));
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleStatusChange(order: AdminOrder, nextStatus: OrderStatus) {
    if (!db) return;
    setUpdatingOrderId(order.id);
    setOrdersError(null);
    try {
      await updateDoc(doc(db, "orders", order.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });

      if (order.userId) {
        try {
          await updateDoc(doc(db, "users", order.userId, "orders", order.id), {
            status: nextStatus,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Top-level order updated; ignore if customer doc doesn't exist
        }
      }
    } catch (err) {
      setOrdersError(formatFirebaseError(err));
    } finally {
      setUpdatingOrderId(null);
    }
  }

  async function handleSyncSquareCustomers() {
    if (!firebaseUser) return;
    setCustomersSyncing(true);
    setCustomersFeedback(null);
    try {
      const idToken = await firebaseUser.getIdToken();
      const response = await fetch("/api/admin/customers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ action: "sync-square" }),
      });
      const data = await readJsonResponse<{
        customers?: AdminCustomerApiItem[];
        message?: string;
        error?: string;
      }>(response);
      if (!response.ok) {
        throw new Error(data.error || "Failed to sync customers with Square.");
      }
      if (Array.isArray(data.customers)) {
        setCustomers(data.customers.map(mapApiCustomer));
        setCustomersError(null);
      }
      setCustomersFeedback({
        type: "success",
        message: data.message || "Square customer sync complete.",
      });
    } catch (err) {
      setCustomersFeedback({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Failed to sync customers with Square.",
      });
    } finally {
      setCustomersSyncing(false);
    }
  }

  async function handleBackfillCustomers() {
    if (!firebaseUser) return;
    setCustomersBackfilling(true);
    setCustomersFeedback(null);
    try {
      const idToken = await firebaseUser.getIdToken();
      const response = await fetch("/api/admin/customers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ action: "backfill-orders" }),
      });
      const data = await readJsonResponse<{
        customers?: AdminCustomerApiItem[];
        message?: string;
        error?: string;
      }>(response);
      if (!response.ok) {
        throw new Error(data.error || "Failed to import customers from orders.");
      }
      if (Array.isArray(data.customers)) {
        setCustomers(data.customers.map(mapApiCustomer));
        setCustomersError(null);
      }
      setCustomersFeedback({
        type: "success",
        message: data.message || "Imported customers from orders.",
      });
    } catch (err) {
      setCustomersFeedback({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Failed to import customers from orders.",
      });
    } finally {
      setCustomersBackfilling(false);
    }
  }

  async function handleSaveSquareSettings(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();
    if (!db) return;

    setSquareSaving(true);
    setSquareFeedback(null);

    try {
      const isConnected = Boolean(
        squareSettings.applicationId.trim() && squareSettings.locationId.trim()
      );
      await setDoc(doc(db, "settings", "square"), {
        connected: isConnected,
        environment: squareSettings.environment,
        applicationId: squareSettings.applicationId.trim(),
        locationId: squareSettings.locationId.trim(),
        merchantName: squareSettings.merchantName.trim() || "Taco Queen",
        syncOrders: squareSettings.syncOrders,
        acceptOnlinePayments: squareSettings.acceptOnlinePayments,
        updatedAt: serverTimestamp(),
      });
      setSquareFeedback({
        type: "success",
        message: isConnected
          ? "Square settings saved and marked as connected."
          : "Square settings saved. Add both Application ID and Location ID to complete connection.",
      });
    } catch (err) {
      setSquareFeedback({
        type: "error",
        message: formatFirebaseError(err),
      });
    } finally {
      setSquareSaving(false);
    }
  }

  async function handleTestSquareConnection() {
    setSquareTesting(true);
    setSquareFeedback(null);
    setDiscoveredLocations([]);

    try {
      const response = await fetch("/api/square", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ environment: squareSettings.environment }),
      });
      const data = (await response.json()) as {
        connected?: boolean;
        locations?: DiscoveredLocation[];
        message?: string;
        error?: string;
      };

      if (!response.ok || !data.connected) {
        throw new Error(data.error || "Square connection test failed.");
      }

      setDiscoveredLocations(data.locations ?? []);
      if (
        data.locations &&
        data.locations.length > 0 &&
        !squareSettings.locationId
      ) {
        setSquareSettings((prev) => ({
          ...prev,
          locationId: data.locations![0].id,
          merchantName: data.locations![0].name || prev.merchantName,
          connected: true,
        }));
      }
      setSquareFeedback({
        type: "success",
        message: data.message || "Connected to Square successfully!",
      });
    } catch (err) {
      setSquareFeedback({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Unable to verify Square connection.",
      });
    } finally {
      setSquareTesting(false);
    }
  }

  async function handleDisconnectSquare() {
    if (!db) return;
    setSquareSaving(true);
    setSquareFeedback(null);
    try {
      await fetch("/api/square", { method: "DELETE" });
      await setDoc(doc(db, "settings", "square"), {
        connected: false,
        environment: squareSettings.environment,
        applicationId: "",
        locationId: "",
        merchantName: "Taco Queen",
        syncOrders: false,
        acceptOnlinePayments: false,
        updatedAt: serverTimestamp(),
      });
      setDiscoveredLocations([]);
      setSquareFeedback({
        type: "success",
        message: "Square account disconnected.",
      });
    } catch (err) {
      setSquareFeedback({
        type: "error",
        message: formatFirebaseError(err),
      });
    } finally {
      setSquareSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-8">
        <div className="h-64 w-full max-w-md animate-pulse bg-queen-blush/60" />
      </div>
    );
  }

  // NOT SIGNED IN: Dedicated Admin Sign-In Screen
  if (!firebaseUser) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-queen-blush/35 px-4 py-12">
        <Link
          href="/"
          aria-label="Go to Taco Queen home page"
          className="mb-6 block focus:outline-none"
        >
          <div className="relative h-20 w-44">
            <Image
              src="/logo/logo-tacoqueen-pink-gold.webp"
              alt="Taco Queen"
              fill
              sizes="176px"
              className="object-contain"
              priority
            />
          </div>
        </Link>

        <div className="w-full max-w-md rounded-none border border-queen-rose/40 bg-white p-6 shadow-sm sm:p-8">
          <h1 className="font-display text-2xl font-extrabold text-queen-dark">
            Admin Sign In
          </h1>

          {!isConfigured && (
            <div className="mt-4 rounded-none border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Firebase environment variables are not configured in{" "}
              <code>.env.local</code>.
            </div>
          )}

          {authError && (
            <div
              role="alert"
              className="mt-4 rounded-none border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
            >
              {authError}
            </div>
          )}

          <form onSubmit={handleAdminLogin} className="mt-6 space-y-4">
            <div>
              <label htmlFor="admin-email" className={LABEL_CLASS}>
                Email
              </label>
              <input
                id="admin-email"
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="you@example.com"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="admin-password" className={LABEL_CLASS}>
                Password
              </label>
              <input
                id="admin-password"
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter password"
                className={INPUT_CLASS}
              />
            </div>
            <button
              type="submit"
              disabled={authBusy}
              className="w-full rounded-none bg-queen-pink px-6 py-4 font-display text-sm font-bold uppercase tracking-wider text-white transition-colors hover:bg-queen-pink-dark disabled:opacity-60"
            >
              {authBusy ? "Signing In..." : "Sign In to Admin"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // SIGNED IN AS ADMIN EMAIL BUT EMAIL NOT YET VERIFIED
  if (isMatchingAdminEmail && !firebaseUser.emailVerified) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-queen-blush/35 px-4 py-12 text-center">
        <div className="w-full max-w-md rounded-none border border-queen-rose/40 bg-white p-8 shadow-sm">
          <h1 className="font-display text-2xl font-extrabold text-queen-dark">
            Verify Your Admin Email
          </h1>
          <p className="mt-2 text-sm text-queen-muted">
            Your account (<strong className="text-queen-dark">{firebaseUser.email}</strong>)
            needs email verification before accessing the Taco Queen Admin
            dashboard.
          </p>

          {verifyNotice && (
            <div
              role="status"
              className="mt-4 rounded-none border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
            >
              {verifyNotice}
            </div>
          )}

          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              onClick={async () => {
                setVerifyNotice(null);
                try {
                  await sendEmailVerification(firebaseUser);
                  setVerifyNotice(
                    `Verification link sent to ${firebaseUser.email}. Check your inbox, then click Refresh below.`
                  );
                } catch (err) {
                  setVerifyNotice(formatFirebaseError(err));
                }
              }}
              className="w-full rounded-none bg-queen-pink px-6 py-3 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-queen-pink-dark"
            >
              Send Verification Email
            </button>
            <button
              type="button"
              onClick={async () => {
                await firebaseUser.reload();
                await firebaseUser.getIdToken(true);
                window.location.reload();
              }}
              className="w-full rounded-none border border-queen-dark/20 px-6 py-3 font-display text-xs font-bold uppercase tracking-wider text-queen-dark hover:border-queen-pink hover:text-queen-pink"
            >
              I&apos;ve Verified — Refresh
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="text-xs font-semibold text-queen-muted underline hover:text-queen-pink"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // SIGNED IN BUT NOT ADMIN
  if (!isAdminUser) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-queen-blush/35 px-4 py-12 text-center">
        <div className="w-full max-w-md rounded-none border border-queen-rose/40 bg-white p-8 shadow-sm">
          <h1 className="font-display text-2xl font-extrabold text-queen-dark">
            Admin Access Required
          </h1>
          <p className="mt-2 text-sm text-queen-muted">
            You are currently signed in as{" "}
            <strong className="text-queen-dark">
              {profile?.email || firebaseUser.email}
            </strong>
            . Please sign in with an authorized administrator account to access
            this dashboard.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => void signOut()}
              className="rounded-none bg-queen-pink px-6 py-3 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-queen-pink-dark"
            >
              Sign Out &amp; Switch Account
            </button>
            <Link
              href="/"
              className="rounded-none border border-queen-dark/20 px-6 py-3 font-display text-xs font-bold uppercase tracking-wider text-queen-dark hover:border-queen-pink hover:text-queen-pink"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-queen-dark text-white">
      {/* Admin Brand Title */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-6">
        <span className="font-display text-lg font-extrabold uppercase tracking-wider text-queen-pink">
          Taco Queen
        </span>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close admin menu"
          className="flex h-9 w-9 items-center justify-center rounded-none border border-white/20 text-white hover:border-queen-pink hover:bg-queen-pink lg:hidden"
        >
          <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
          >
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Vertical Navigation Menu */}
      <nav aria-label="Admin sidebar navigation" className="flex-1 py-4">
        <button
          type="button"
          onClick={() => {
            setActiveSection("orders");
            setSidebarOpen(false);
          }}
          className={`flex w-full items-center justify-between px-6 py-4 text-left font-display text-xs font-bold uppercase tracking-wider transition-colors ${
            activeSection === "orders"
              ? "bg-queen-pink text-white"
              : "text-white/80 hover:bg-white/10 hover:text-white"
          }`}
        >
          <span className="inline-flex items-center gap-3">
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
              <rect width="6" height="4" x="9" y="3" />
              <path d="M9 12h6M9 16h6" />
            </svg>
            Orders
          </span>
          <span
            className={`px-2 py-0.5 text-[11px] font-bold ${
              activeSection === "orders"
                ? "bg-white/20 text-white"
                : "bg-white/10 text-queen-rose"
            }`}
          >
            {orders.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveSection("customers");
            setSidebarOpen(false);
          }}
          className={`flex w-full items-center justify-between px-6 py-4 text-left font-display text-xs font-bold uppercase tracking-wider transition-colors ${
            activeSection === "customers"
              ? "bg-queen-pink text-white"
              : "text-white/80 hover:bg-white/10 hover:text-white"
          }`}
        >
          <span className="inline-flex items-center gap-3">
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
            Customers
          </span>
          <span
            className={`px-2 py-0.5 text-[11px] font-bold ${
              activeSection === "customers"
                ? "bg-white/20 text-white"
                : "bg-white/10 text-queen-rose"
            }`}
          >
            {customers.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveSection("products");
            setSidebarOpen(false);
          }}
          className={`flex w-full items-center justify-between px-6 py-4 text-left font-display text-xs font-bold uppercase tracking-wider transition-colors ${
            activeSection === "products"
              ? "bg-queen-pink text-white"
              : "text-white/80 hover:bg-white/10 hover:text-white"
          }`}
        >
          <span className="inline-flex items-center gap-3">
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
              <path d="M3 6h18" />
              <path d="M16 10a4 4 0 0 1-8 0" />
            </svg>
            Products
          </span>
          <span
            className={`px-2 py-0.5 text-[11px] font-bold ${
              activeSection === "products"
                ? "bg-white/20 text-white"
                : "bg-white/10 text-queen-rose"
            }`}
          >
            {products.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveSection("media");
            setSidebarOpen(false);
          }}
          className={`flex w-full items-center justify-between px-6 py-4 text-left font-display text-xs font-bold uppercase tracking-wider transition-colors ${
            activeSection === "media"
              ? "bg-queen-pink text-white"
              : "text-white/80 hover:bg-white/10 hover:text-white"
          }`}
        >
          <span className="inline-flex items-center gap-3">
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect width="18" height="18" x="3" y="3" />
              <circle cx="9" cy="9" r="2" />
              <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
            </svg>
            Media
          </span>
          {mediaCount !== null && (
            <span
              className={`px-2 py-0.5 text-[11px] font-bold ${
                activeSection === "media"
                  ? "bg-white/20 text-white"
                  : "bg-white/10 text-queen-rose"
              }`}
            >
              {mediaCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveSection("square");
            setSidebarOpen(false);
          }}
          className={`flex w-full items-center justify-between px-6 py-4 text-left font-display text-xs font-bold uppercase tracking-wider transition-colors ${
            activeSection === "square"
              ? "bg-queen-pink text-white"
              : "text-white/80 hover:bg-white/10 hover:text-white"
          }`}
        >
          <span className="inline-flex items-center gap-3">
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect width="18" height="18" x="3" y="3" />
              <rect width="6" height="6" x="9" y="9" />
            </svg>
            Square Connection
          </span>
        </button>
      </nav>

      {/* Sidebar Bottom: Account + Sign Out */}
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
  );

  // AUTHENTICATED ADMIN SHELL WITH LEFT VERTICAL SIDEBAR
  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop Fixed Left Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {sidebarOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigation"
          className="fixed inset-0 z-50 flex bg-queen-dark/65 backdrop-blur-xs lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSidebarOpen(false);
          }}
        >
          <aside className="h-full w-64 shrink-0 shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Right Workspace Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Admin Top Header */}
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-queen-rose/30 bg-white px-4 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open admin menu"
              className="flex h-10 w-10 items-center justify-center rounded-none border border-queen-pink/40 text-queen-pink hover:bg-queen-pink hover:text-white lg:hidden"
            >
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
                strokeLinecap="round"
              >
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            </button>
            <h1 className="font-display text-xl font-extrabold tracking-tight text-queen-dark sm:text-2xl">
              {activeSection === "orders"
                ? "Orders"
                : activeSection === "customers"
                  ? "Customers"
                  : activeSection === "products"
                    ? "Products"
                    : activeSection === "media"
                      ? "Media"
                      : "Square Connection"}
            </h1>
          </div>

          <span className="hidden text-xs font-medium text-queen-muted sm:inline">
            Taco Queen Admin
          </span>
        </header>

        {/* Main Workspace Content */}
        <main className="flex-1 p-4 sm:p-8">
          {/* ORDERS SECTION */}
          {activeSection === "orders" && (
            <div className="space-y-6">
              {/* KPI Strip */}
              <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                <div className="rounded-none border border-queen-rose/35 bg-white p-5">
                  <p className="font-display text-xs font-bold uppercase tracking-wider text-queen-muted">
                    Total Orders
                  </p>
                  <p className="mt-2 font-display text-3xl font-extrabold text-queen-dark">
                    {stats.total}
                  </p>
                </div>
                <div className="rounded-none border border-queen-rose/35 bg-white p-5">
                  <p className="font-display text-xs font-bold uppercase tracking-wider text-queen-muted">
                    In Kitchen
                  </p>
                  <p className="mt-2 font-display text-3xl font-extrabold text-queen-pink">
                    {stats.preparing}
                  </p>
                </div>
                <div className="rounded-none border border-queen-rose/35 bg-white p-5">
                  <p className="font-display text-xs font-bold uppercase tracking-wider text-queen-muted">
                    Completed
                  </p>
                  <p className="mt-2 font-display text-3xl font-extrabold text-emerald-700">
                    {stats.completed}
                  </p>
                </div>
                <div className="rounded-none border border-queen-rose/35 bg-white p-5">
                  <p className="font-display text-xs font-bold uppercase tracking-wider text-queen-muted">
                    Total Sales
                  </p>
                  <p className="mt-2 font-display text-3xl font-extrabold text-queen-dark">
                    {formatPrice(stats.revenue)}
                  </p>
                </div>
              </div>

              {/* Filters & Search */}
              <div className="flex flex-col gap-4 rounded-none border border-queen-rose/35 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-2">
                  {(["All", ...ORDER_STATUSES] as StatusFilter[]).map(
                    (status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setStatusFilter(status)}
                        className={`rounded-none px-4 py-2 text-xs font-bold uppercase tracking-wider transition-colors ${
                          statusFilter === status
                            ? "bg-queen-pink text-white"
                            : "bg-queen-blush/60 text-queen-dark hover:bg-queen-blush"
                        }`}
                      >
                        {status}
                      </button>
                    )
                  )}
                </div>

                <div className="w-full sm:w-64">
                  <label htmlFor="admin-order-search" className="sr-only">
                    Search orders
                  </label>
                  <input
                    id="admin-order-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search #order, name, phone..."
                    className="w-full rounded-none border border-queen-rose/60 bg-white px-3.5 py-2 text-base text-queen-dark placeholder:text-queen-muted/70 focus:border-queen-pink focus:outline-none sm:text-sm"
                  />
                </div>
              </div>

              {ordersError && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-none border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
                >
                  <span>{ordersError}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setOrdersError(null);
                      setOrdersLoading(true);
                      setOrdersRefreshKey((k) => k + 1);
                    }}
                    className="rounded-none border border-rose-300 bg-white px-3 py-1 text-xs font-bold uppercase tracking-wider text-rose-800 hover:bg-rose-100"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* Orders Table */}
              <div className="overflow-x-auto rounded-none border border-queen-rose/35 bg-white">
                {ordersLoading ? (
                  <div className="p-8">
                    <div className="h-40 animate-pulse bg-queen-blush/50" />
                  </div>
                ) : filteredOrders.length === 0 ? (
                  <div className="px-6 py-16 text-center">
                    <p className="font-display text-lg font-bold text-queen-dark">
                      No orders found
                    </p>
                    <p className="mt-1 text-sm text-queen-muted">
                      New orders placed from Checkout will appear here in real
                      time.
                    </p>
                  </div>
                ) : (
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-queen-rose/35 bg-queen-blush/40 font-display text-xs font-bold uppercase tracking-wider text-queen-dark">
                        <th className="px-5 py-4">Order #</th>
                        <th className="px-5 py-4">Date</th>
                        <th className="px-5 py-4">Customer</th>
                        <th className="px-5 py-4">Phone</th>
                        <th className="px-5 py-4">Email</th>
                        <th className="px-5 py-4">Status</th>
                        <th className="px-5 py-4 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-queen-rose/25">
                      {filteredOrders.map((order) => {
                        const isExpanded = expandedOrderId === order.id;
                        const itemCount = order.items.reduce(
                          (sum, i) => sum + i.quantity,
                          0
                        );

                        return (
                          <Fragment key={order.id}>
                            <tr className="transition-colors hover:bg-queen-blush/20">
                              <td className="whitespace-nowrap px-5 py-4 align-top">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedOrderId(
                                      isExpanded ? null : order.id
                                    )
                                  }
                                  className="text-left focus:outline-none"
                                >
                                  <p className="font-display font-extrabold text-queen-pink hover:underline">
                                    #{order.reference}
                                  </p>
                                  <p className="mt-0.5 text-xs text-queen-muted">
                                    {itemCount}{" "}
                                    {itemCount === 1 ? "item" : "items"} ·{" "}
                                    {order.fulfillment === "delivery"
                                      ? "Delivery"
                                      : "Pickup"}{" "}
                                    ({order.timing}) ·{" "}
                                    {isExpanded
                                      ? "Hide details"
                                      : "View details"}
                                  </p>
                                </button>
                              </td>
                              <td className="whitespace-nowrap px-5 py-4 align-top text-queen-muted">
                                {order.dateFormatted}
                              </td>
                              <td className="whitespace-nowrap px-5 py-4 align-top text-queen-muted">
                                {order.customerName}
                              </td>
                              <td className="whitespace-nowrap px-5 py-4 align-top text-queen-muted">
                                {order.customerPhone ? (
                                  <a
                                    href={`tel:${order.customerPhone.replace(/[^\d+]/g, "")}`}
                                    className="hover:text-queen-pink hover:underline"
                                  >
                                    {order.customerPhone}
                                  </a>
                                ) : (
                                  "—"
                                )}
                              </td>
                              <td className="whitespace-nowrap px-5 py-4 align-top text-queen-muted">
                                {order.customerEmail ? (
                                  <a
                                    href={`mailto:${order.customerEmail}`}
                                    className="hover:text-queen-pink hover:underline"
                                  >
                                    {order.customerEmail}
                                  </a>
                                ) : (
                                  "—"
                                )}
                              </td>
                              <td className="px-5 py-4 align-top">
                                <select
                                  aria-label={`Status for order ${order.reference}`}
                                  value={order.status}
                                  disabled={updatingOrderId === order.id}
                                  onChange={(e) =>
                                    void handleStatusChange(
                                      order,
                                      e.target.value as OrderStatus
                                    )
                                  }
                                  className={`rounded-none border px-3 py-1.5 text-xs font-bold uppercase tracking-wide focus:border-queen-pink focus:outline-none disabled:opacity-60 ${getStatusClasses(order.status)}`}
                                >
                                  {ORDER_STATUSES.map((statusOption) => (
                                    <option
                                      key={statusOption}
                                      value={statusOption}
                                    >
                                      {statusOption}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="whitespace-nowrap px-5 py-4 text-right align-top font-display font-extrabold text-queen-dark">
                                {formatPrice(order.total)}
                              </td>
                            </tr>

                            {isExpanded && (
                              <tr className="bg-queen-blush/25">
                                <td colSpan={7} className="px-6 py-5">
                                  <div className="grid gap-6 md:grid-cols-2">
                                    <div>
                                      <p className="font-display text-xs font-bold uppercase tracking-wider text-queen-dark">
                                        Items Ordered
                                      </p>
                                      <ul className="mt-2.5 space-y-1.5 text-sm">
                                        {order.items.map((item) => (
                                          <li
                                            key={`${order.id}-${item.id}`}
                                            className="flex justify-between text-queen-dark"
                                          >
                                            <span>
                                              {item.quantity} × {item.name}
                                              {item.sku ? (
                                                <span className="ml-1.5 text-xs text-queen-muted">
                                                  ({item.sku})
                                                </span>
                                              ) : null}
                                            </span>
                                            <span className="font-semibold">
                                              {formatPrice(
                                                item.price * item.quantity
                                              )}
                                            </span>
                                          </li>
                                        ))}
                                      </ul>
                                      <div className="mt-3 space-y-1 border-t border-queen-rose/30 pt-2.5 text-xs text-queen-muted">
                                        <div className="flex justify-between">
                                          <span>Subtotal</span>
                                          <span>
                                            {formatPrice(order.subtotal)}
                                          </span>
                                        </div>
                                        <div className="flex justify-between">
                                          <span>Tax</span>
                                          <span>{formatPrice(order.tax)}</span>
                                        </div>
                                        {order.deliveryFee > 0 && (
                                          <div className="flex justify-between">
                                            <span>Delivery / Shipping</span>
                                            <span>
                                              {formatPrice(order.deliveryFee)}
                                            </span>
                                          </div>
                                        )}
                                        {order.tip > 0 && (
                                          <div className="flex justify-between">
                                            <span>Tip</span>
                                            <span>
                                              {formatPrice(order.tip)}
                                            </span>
                                          </div>
                                        )}
                                        {order.cartDiscountAmount && (
                                          <div className="flex justify-between text-emerald-700">
                                            <span>Cart Discount</span>
                                            <span>
                                              -{formatPrice(order.cartDiscountAmount)}
                                            </span>
                                          </div>
                                        )}
                                        {order.discountAmount && (
                                          <div className="flex justify-between text-emerald-700">
                                            <span>
                                              Discount
                                              {order.couponCode
                                                ? ` (${order.couponCode})`
                                                : ""}
                                            </span>
                                            <span>
                                              -{formatPrice(order.discountAmount)}
                                            </span>
                                          </div>
                                        )}
                                        {order.refundAmount && (
                                          <div className="flex justify-between text-rose-700">
                                            <span>Refunded</span>
                                            <span>
                                              -{formatPrice(order.refundAmount)}
                                            </span>
                                          </div>
                                        )}
                                      </div>
                                    </div>

                                    <div className="space-y-2 text-sm">
                                      <p className="font-display text-xs font-bold uppercase tracking-wider text-queen-dark">
                                        Customer &amp; Fulfillment
                                      </p>
                                      <p className="text-queen-dark">
                                        <strong>Name:</strong>{" "}
                                        {order.customerName}
                                        {order.billingCompany
                                          ? ` (${order.billingCompany})`
                                          : ""}
                                      </p>
                                      <p className="text-queen-dark">
                                        <strong>Phone:</strong>{" "}
                                        {order.customerPhone ? (
                                          <a
                                            href={`tel:${order.customerPhone.replace(/[^\d+]/g, "")}`}
                                            className="text-queen-pink hover:underline"
                                          >
                                            {order.customerPhone}
                                          </a>
                                        ) : (
                                          <span className="text-queen-muted">
                                            —
                                          </span>
                                        )}
                                      </p>
                                      <p className="text-queen-dark">
                                        <strong>Email:</strong>{" "}
                                        {order.customerEmail || "—"}
                                      </p>
                                      <p className="text-queen-dark">
                                        <strong>Payment:</strong>{" "}
                                        {order.paymentMethodTitle ||
                                          (order.paymentMethod === "card"
                                            ? "Online Card / Wallet"
                                            : "Pay at Pickup")}
                                        {order.paymentStatus === "paid" && (
                                          <span className="ml-2 inline-block border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold uppercase text-emerald-800">
                                            Paid
                                          </span>
                                        )}
                                      </p>
                                      {order.receiptUrl && (
                                        <p className="text-queen-dark">
                                          <strong>Square Receipt:</strong>{" "}
                                          <a
                                            href={order.receiptUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-queen-pink hover:underline"
                                          >
                                            View Receipt →
                                          </a>
                                        </p>
                                      )}
                                      {order.shippingMethodTitle && (
                                        <p className="text-queen-dark">
                                          <strong>Shipping Method:</strong>{" "}
                                          {order.shippingMethodTitle}
                                        </p>
                                      )}
                                      {order.billingFullAddress && (
                                        <p className="text-queen-dark">
                                          <strong>Billing Address:</strong>{" "}
                                          {order.billingFullAddress}
                                        </p>
                                      )}
                                      {order.shippingFullAddress &&
                                        order.shippingFullAddress !==
                                          order.billingFullAddress && (
                                          <p className="text-queen-dark">
                                            <strong>Shipping Address:</strong>{" "}
                                            {order.shippingFullAddress}
                                          </p>
                                        )}
                                      {order.deliveryAddress && (
                                        <p className="text-queen-dark">
                                          <strong>Delivery Address:</strong>{" "}
                                          {order.deliveryAddress}
                                        </p>
                                      )}
                                      {order.notes && (
                                        <p className="text-queen-muted">
                                          <strong>Notes:</strong> {order.notes}
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* CUSTOMERS SECTION */}
          {activeSection === "customers" && (
            <div className="space-y-6">
              {/* KPI Strip */}
              <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                <div className="rounded-none border border-queen-rose/35 bg-white p-5">
                  <p className="font-display text-xs font-bold uppercase tracking-wider text-queen-muted">
                    Total Customers
                  </p>
                  <p className="mt-2 font-display text-3xl font-extrabold text-queen-dark">
                    {customerStats.total}
                  </p>
                </div>
                <div className="rounded-none border border-queen-rose/35 bg-white p-5">
                  <p className="font-display text-xs font-bold uppercase tracking-wider text-queen-muted">
                    Square Synced
                  </p>
                  <p className="mt-2 font-display text-3xl font-extrabold text-emerald-700">
                    {customerStats.squareSynced}
                  </p>
                </div>
                <div className="rounded-none border border-queen-rose/35 bg-white p-5">
                  <p className="font-display text-xs font-bold uppercase tracking-wider text-queen-muted">
                    Website Buyers
                  </p>
                  <p className="mt-2 font-display text-3xl font-extrabold text-queen-pink">
                    {customerStats.website}
                  </p>
                </div>
                <div className="rounded-none border border-queen-rose/35 bg-white p-5">
                  <p className="font-display text-xs font-bold uppercase tracking-wider text-queen-muted">
                    Square POS
                  </p>
                  <p className="mt-2 font-display text-3xl font-extrabold text-queen-dark">
                    {customerStats.squarePos}
                  </p>
                </div>
              </div>

              {/* Filters, Search & Square Sync Controls */}
              <div className="flex flex-col gap-4 rounded-none border border-queen-rose/35 bg-white p-4 xl:flex-row xl:items-center xl:justify-between">
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: "all", label: "All" },
                      { id: "website", label: "Website" },
                      { id: "square_pos", label: "Square POS" },
                      { id: "both", label: "Both" },
                    ] as const
                  ).map((filter) => (
                    <button
                      key={filter.id}
                      type="button"
                      onClick={() => setCustomerSourceFilter(filter.id)}
                      className={`rounded-none px-4 py-2 text-xs font-bold uppercase tracking-wider transition-colors ${
                        customerSourceFilter === filter.id
                          ? "bg-queen-pink text-white"
                          : "bg-queen-blush/60 text-queen-dark hover:bg-queen-blush"
                      }`}
                    >
                      {filter.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="w-full sm:w-60">
                    <label htmlFor="admin-customer-search" className="sr-only">
                      Search customers
                    </label>
                    <input
                      id="admin-customer-search"
                      type="search"
                      value={customerSearchQuery}
                      onChange={(e) => setCustomerSearchQuery(e.target.value)}
                      placeholder="Search name, phone, email..."
                      className="w-full rounded-none border border-queen-rose/60 bg-white px-3.5 py-2 text-sm text-queen-dark placeholder:text-queen-muted/70 focus:border-queen-pink focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleBackfillCustomers()}
                      disabled={customersBackfilling || customersSyncing}
                      className="rounded-none border border-queen-dark/25 bg-white px-4 py-2 font-display text-xs font-bold uppercase tracking-wider text-queen-dark transition-colors hover:border-queen-pink hover:text-queen-pink disabled:opacity-60"
                    >
                      {customersBackfilling
                        ? "Importing..."
                        : "Import from Orders"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSyncSquareCustomers()}
                      disabled={customersSyncing || customersBackfilling}
                      className="rounded-none bg-queen-dark px-4 py-2 font-display text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-queen-pink disabled:opacity-60"
                    >
                      {customersSyncing ? "Syncing..." : "Sync with Square"}
                    </button>
                  </div>
                </div>
              </div>

              {customersFeedback && (
                <div
                  role="status"
                  className={`rounded-none border px-4 py-3 text-sm font-medium ${
                    customersFeedback.type === "success"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-rose-200 bg-rose-50 text-rose-800"
                  }`}
                >
                  {customersFeedback.message}
                </div>
              )}

              {customersError && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-none border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
                >
                  <span>{customersError}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomersError(null);
                      setCustomersLoading(true);
                      setCustomersRefreshKey((k) => k + 1);
                    }}
                    className="rounded-none border border-rose-300 bg-white px-3 py-1 text-xs font-bold uppercase tracking-wider text-rose-800 hover:bg-rose-100"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* Customers Table */}
              <div className="overflow-x-auto rounded-none border border-queen-rose/35 bg-white">
                {customersLoading ? (
                  <div className="p-8">
                    <div className="h-40 animate-pulse bg-queen-blush/50" />
                  </div>
                ) : filteredCustomers.length === 0 ? (
                  <div className="px-6 py-16 text-center">
                    <p className="font-display text-lg font-bold text-queen-dark">
                      No customers yet
                    </p>
                    <p className="mt-1 text-sm text-queen-muted">
                      Customers are added automatically on checkout, or click{" "}
                      <strong>Import from Orders</strong> /{" "}
                      <strong>Sync with Square</strong> above.
                    </p>
                  </div>
                ) : (
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-queen-rose/35 bg-queen-blush/40 font-display text-xs font-bold uppercase tracking-wider text-queen-dark">
                        <th className="px-5 py-4">Customer</th>
                        <th className="px-5 py-4">Phone</th>
                        <th className="px-5 py-4">Email</th>
                        <th className="px-5 py-4">Source</th>
                        <th className="px-5 py-4">Square POS</th>
                        <th className="px-5 py-4">Orders</th>
                        <th className="px-5 py-4 text-right">Total Spent</th>
                        <th className="w-24 px-5 py-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-queen-rose/25">
                      {filteredCustomers.map((customer) => (
                        <tr
                          key={customer.id}
                          className="transition-colors hover:bg-queen-blush/20"
                        >
                          <td className="whitespace-nowrap px-5 py-4 align-top text-queen-muted">
                            {customer.name}
                          </td>
                          <td className="whitespace-nowrap px-5 py-4 align-top text-queen-muted">
                            {customer.phone ? (
                              <a
                                href={`tel:${customer.phone.replace(/[^\d+]/g, "")}`}
                                className="hover:text-queen-pink hover:underline"
                              >
                                {customer.phone}
                              </a>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="whitespace-nowrap px-5 py-4 align-top text-queen-muted">
                            {customer.email ? (
                              <a
                                href={`mailto:${customer.email}`}
                                className="hover:text-queen-pink hover:underline"
                              >
                                {customer.email}
                              </a>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="whitespace-nowrap px-5 py-4 align-top">
                            <span className="inline-block border border-queen-rose/45 bg-queen-blush/40 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-queen-dark">
                              {customer.source === "both"
                                ? "Website & POS"
                                : customer.source === "square_pos"
                                  ? "Square POS"
                                  : "Website"}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-5 py-4 align-top">
                            {customer.squareCustomerId ? (
                              <span className="inline-block border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-emerald-800">
                                Synced
                              </span>
                            ) : (
                              <span className="inline-block border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-amber-800">
                                Pending
                              </span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-5 py-4 align-top text-queen-muted">
                            {customer.orderCount}
                          </td>
                          <td className="whitespace-nowrap px-5 py-4 text-right align-top font-display font-extrabold text-queen-dark">
                            {formatPrice(customer.totalSpent)}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 text-right align-top">
                            <Link
                              href={`/admin/customers/${customer.id}`}
                              aria-label={`Edit ${customer.name}`}
                              title={`Edit ${customer.name}`}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-none border border-queen-rose/50 bg-white text-queen-dark transition-colors hover:border-queen-pink hover:bg-queen-pink hover:text-white"
                            >
                              <svg
                                className="h-4 w-4"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth={2}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
                                <path d="M12 20h9" />
                                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                              </svg>
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* PRODUCTS TABLE SECTION */}
          {activeSection === "products" && (
            <div className="space-y-6">
              {/* Category Filter & Search */}
              <div className="flex flex-col gap-4 rounded-none border border-queen-rose/35 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setProductCategoryFilter("all")}
                    className={`rounded-none px-4 py-2 text-xs font-bold uppercase tracking-wider transition-colors ${
                      productCategoryFilter === "all"
                        ? "bg-queen-pink text-white"
                        : "bg-queen-blush/60 text-queen-dark hover:bg-queen-blush"
                    }`}
                  >
                    All ({products.length})
                  </button>
                  {MENU_CATEGORIES.map((category) => (
                    <button
                      key={category.id}
                      type="button"
                      onClick={() => setProductCategoryFilter(category.id)}
                      className={`rounded-none px-4 py-2 text-xs font-bold uppercase tracking-wider transition-colors ${
                        productCategoryFilter === category.id
                          ? "bg-queen-pink text-white"
                          : "bg-queen-blush/60 text-queen-dark hover:bg-queen-blush"
                      }`}
                    >
                      {category.name}
                    </button>
                  ))}
                </div>

                <div className="w-full sm:w-64">
                  <label htmlFor="admin-product-search" className="sr-only">
                    Search products
                  </label>
                  <input
                    id="admin-product-search"
                    type="search"
                    value={productSearchQuery}
                    onChange={(e) => setProductSearchQuery(e.target.value)}
                    placeholder="Search name, SKU, category..."
                    className="w-full rounded-none border border-queen-rose/60 bg-white px-3.5 py-2 text-base text-queen-dark placeholder:text-queen-muted/70 focus:border-queen-pink focus:outline-none sm:text-sm"
                  />
                </div>
              </div>

              {/* Products Table */}
              <div className="overflow-x-auto rounded-none border border-queen-rose/35 bg-white">
                {filteredProducts.length === 0 ? (
                  <div className="px-6 py-16 text-center">
                    <p className="font-display text-lg font-bold text-queen-dark">
                      No products match your search
                    </p>
                  </div>
                ) : (
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-queen-rose/35 bg-queen-blush/40 font-display text-xs font-bold uppercase tracking-wider text-queen-dark">
                        <th className="w-20 px-5 py-4">Thumb</th>
                        <th className="px-5 py-4">Name</th>
                        <th className="px-5 py-4">SKU</th>
                        <th className="px-5 py-4">Price</th>
                        <th className="px-5 py-4">Category</th>
                        <th className="w-24 px-5 py-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-queen-rose/25">
                      {filteredProducts.map((product) => (
                        <tr
                          key={product.id}
                          className="transition-colors hover:bg-queen-blush/20"
                        >
                          <td className="px-5 py-3">
                            <div className="relative h-14 w-14 overflow-hidden border border-queen-rose/30 bg-queen-blush">
                              <Image
                                src={product.image}
                                alt={product.name}
                                fill
                                sizes="56px"
                                className="object-cover"
                              />
                            </div>
                          </td>
                          <td className="px-5 py-3">
                            <p className="font-display font-bold text-queen-dark">
                              {product.name}
                            </p>
                            {product.options && product.options.length > 0 && (
                              <p className="mt-0.5 text-xs text-queen-muted">
                                {product.options
                                  .map((opt) => `${opt.label} ($${opt.price})`)
                                  .join(" · ")}
                              </p>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 font-mono text-xs font-semibold text-queen-muted">
                            {product.sku}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 font-display font-extrabold text-queen-dark">
                            {formatItemPriceDisplay(product)}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 text-queen-muted">
                            {getCategoryName(product.category)}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 text-right">
                            <Link
                              href={`/admin/products/${product.id}`}
                              aria-label={`Edit ${product.name}`}
                              title={`Edit ${product.name}`}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-none border border-queen-rose/50 bg-white text-queen-dark transition-colors hover:border-queen-pink hover:bg-queen-pink hover:text-white"
                            >
                              <svg
                                className="h-4 w-4"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth={2}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
                                <path d="M12 20h9" />
                                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                              </svg>
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* MEDIA LIBRARY SECTION */}
          {activeSection === "media" && (
            <AdminMediaLibrary onCountChange={setMediaCount} />
          )}

          {/* SQUARE CONNECTION SECTION */}
          {activeSection === "square" && (
            <div className="max-w-3xl">
              <div className="rounded-none border border-queen-rose/35 bg-white p-6 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-queen-rose/25 pb-5">
                  <div>
                    <h2 className="font-display text-2xl font-extrabold text-queen-dark">
                      Connect to Square
                    </h2>
                    <p className="mt-1 text-sm text-queen-muted">
                      Link your Square POS &amp; Payments account for Taco
                      Queen.
                    </p>
                  </div>
                  <span
                    className={`rounded-none border px-3 py-1 font-display text-xs font-bold uppercase tracking-wider ${
                      squareSettings.connected
                        ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                        : "border-amber-300 bg-amber-50 text-amber-900"
                    }`}
                  >
                    {squareSettings.connected ? "Connected" : "Not Connected"}
                  </span>
                </div>

                {squareFeedback && (
                  <div
                    role="status"
                    className={`mt-5 rounded-none border px-4 py-3 text-sm font-medium ${
                      squareFeedback.type === "success"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-rose-200 bg-rose-50 text-rose-800"
                    }`}
                  >
                    {squareFeedback.message}
                  </div>
                )}

                <div className="mt-6 space-y-5">
                  {/* Primary OAuth Redirect CTA */}
                  <div className="border border-queen-rose/40 bg-queen-blush/35 p-6">
                    <p className="font-display text-base font-bold text-queen-dark">
                      {squareSettings.connected
                        ? `Connected to ${squareSettings.merchantName}`
                        : "Connect Your Square Account"}
                    </p>
                    <p className="mt-1.5 text-sm leading-relaxed text-queen-muted">
                      {squareSettings.connected
                        ? "Your Taco Queen Square account is connected and ready to accept online payments and sync orders."
                        : "Click below to sign in to your Square account and authorize Taco Queen. Once approved, you'll be redirected right back here."}
                    </p>

                    <div className="mt-5 flex flex-wrap gap-3">
                      <a
                        href="/api/square/connect"
                        className="inline-flex items-center justify-center gap-2.5 rounded-none bg-queen-dark px-7 py-3.5 font-display text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-queen-pink"
                      >
                        <svg
                          className="h-4 w-4"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={2.2}
                          aria-hidden="true"
                        >
                          <rect width="18" height="18" x="3" y="3" />
                          <rect
                            width="6"
                            height="6"
                            x="9"
                            y="9"
                            fill="currentColor"
                          />
                        </svg>
                        {squareSettings.connected
                          ? "Reconnect Square Account"
                          : "Connect with Square"}
                      </a>

                      {squareSettings.connected && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleTestSquareConnection()}
                            disabled={squareTesting}
                            className="rounded-none border border-queen-dark/25 bg-white px-5 py-3.5 font-display text-xs font-bold uppercase tracking-wider text-queen-dark transition-colors hover:border-queen-pink hover:text-queen-pink disabled:opacity-60"
                          >
                            {squareTesting ? "Checking..." : "Verify Connection"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDisconnectSquare()}
                            disabled={squareSaving}
                            className="rounded-none border border-rose-300 bg-white px-5 py-3.5 font-display text-xs font-bold uppercase tracking-wider text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-60"
                          >
                            Disconnect
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Sync & Payment Preferences (shown once connected) */}
                {squareSettings.connected && (
                  <form
                    onSubmit={handleSaveSquareSettings}
                    className="mt-6 space-y-4 border-t border-queen-rose/25 pt-6"
                  >
                    <p className={LABEL_CLASS}>Store &amp; Payment Settings</p>
                    <div className="space-y-3 pt-1">
                      <label className="flex items-center gap-3 text-sm text-queen-dark">
                        <input
                          type="checkbox"
                          checked={squareSettings.acceptOnlinePayments}
                          onChange={(e) =>
                            setSquareSettings((prev) => ({
                              ...prev,
                              acceptOnlinePayments: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 accent-queen-pink"
                        />
                        Accept online card, Apple Pay &amp; Google Pay via Square
                      </label>
                      <label className="flex items-center gap-3 text-sm text-queen-dark">
                        <input
                          type="checkbox"
                          checked={squareSettings.syncOrders}
                          onChange={(e) =>
                            setSquareSettings((prev) => ({
                              ...prev,
                              syncOrders: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 accent-queen-pink"
                        />
                        Sync website pickup &amp; delivery orders to Square POS
                      </label>
                    </div>

                    <div className="pt-1">
                      <button
                        type="submit"
                        disabled={squareSaving}
                        className="rounded-none bg-queen-pink px-7 py-3.5 font-display text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-queen-pink-dark disabled:opacity-60"
                      >
                        {squareSaving ? "Saving..." : "Save Settings"}
                      </button>
                    </div>
                  </form>
                )}

                {discoveredLocations.length > 0 && (
                  <div className="mt-6 border-t border-queen-rose/25 pt-5">
                    <p className={LABEL_CLASS}>Discovered Square Locations</p>
                    <div className="mt-2 space-y-2">
                      {discoveredLocations.map((loc) => (
                        <div
                          key={loc.id}
                          className="flex items-center justify-between border border-queen-rose/35 bg-queen-blush/25 px-4 py-3 text-sm"
                        >
                          <div>
                            <p className="font-semibold text-queen-dark">
                              {loc.name}
                            </p>
                            <p className="text-xs text-queen-muted">
                              ID: {loc.id}
                              {loc.city ? ` · ${loc.city}, ${loc.state}` : ""}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setSquareSettings((prev) => ({
                                ...prev,
                                locationId: loc.id,
                                merchantName: loc.name,
                              }))
                            }
                            className="rounded-none bg-queen-pink px-3 py-1.5 text-xs font-bold uppercase text-white hover:bg-queen-pink-dark"
                          >
                            Use Location
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
