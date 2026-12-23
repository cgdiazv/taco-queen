"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updatePassword,
  updateProfile,
  type User,
} from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Timestamp,
} from "firebase/firestore";
import { auth, db, isFirebaseConfigured } from "@/lib/firebase";

export interface SavedAddress {
  id: string;
  label: string;
  street: string;
  apt?: string;
  city: string;
  state: string;
  zipCode: string;
  isDefault: boolean;
}

export interface OrderLineItem {
  id: string;
  name: string;
  quantity: number;
  price: number;
  sku?: string;
  itemNumber?: number;
}

export type OrderStatus =
  | "Preparing"
  | "Ready for Pickup"
  | "Completed"
  | "Cancelled";

export interface RecentOrder {
  id: string;
  reference: string;
  date: string;
  status: OrderStatus;
  items: OrderLineItem[];
  total: number;
  notes?: string;
}

export interface RecordOrderInput {
  reference: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  fulfillment: "pickup" | "delivery";
  timing: string;
  deliveryAddress?: string;
  paymentMethod: "counter" | "card";
  items: OrderLineItem[];
  subtotal: number;
  tax: number;
  deliveryFee: number;
  tip: number;
  total: number;
  notes?: string;
  skipStoreOrderWrite?: boolean;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  phone: string;
}

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  addresses: SavedAddress[];
  orders: RecentOrder[];
  loading: boolean;
  isConfigured: boolean;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  registerWithEmail: (input: {
    name: string;
    email: string;
    phone: string;
    password: string;
  }) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateAccountProfile: (input: {
    name: string;
    phone: string;
    newPassword?: string;
  }) => Promise<void>;
  addAddress: (input: Omit<SavedAddress, "id">) => Promise<void>;
  removeAddress: (addressId: string) => Promise<void>;
  setDefaultAddress: (addressId: string) => Promise<void>;
  recordOrder: (input: RecordOrderInput) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function formatFirebaseError(error: unknown): string {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code ?? "")
      : "";

  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Invalid email or password.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Please sign in.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/weak-password":
      return "Password must be at least 6 characters.";
    case "auth/requires-recent-login":
      return "For security, please sign out and sign back in before changing your password.";
    case "auth/popup-closed-by-user":
      return "Sign-in popup was closed before finishing.";
    case "auth/unauthorized-domain":
      return "This domain is not authorized in Firebase Auth settings.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a moment and try again.";
    case "permission-denied":
      return "Unable to save right now. Please refresh or sign in again.";
    default:
      return error instanceof Error
        ? error.message
        : "Something went wrong. Please try again.";
  }
}

function formatTimestamp(ts: Timestamp | undefined): string {
  if (!ts) return "Just now";
  try {
    return ts.toDate().toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "Just now";
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [orders, setOrders] = useState<RecentOrder[]>([]);
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);

  const cleanupSubsRef = useRef<() => void>(() => {});
  const isRegisteringRef = useRef(false);
  const authEventVersionRef = useRef(0);

  useEffect(() => {
    if (!auth || !db) {
      return;
    }

    const activeDb = db;
    let isMounted = true;
    let unsubProfile: (() => void) | null = null;
    let unsubAddresses: (() => void) | null = null;
    let unsubOrders: (() => void) | null = null;

    const cleanupUserSubscriptions = () => {
      unsubProfile?.();
      unsubAddresses?.();
      unsubOrders?.();
      unsubProfile = null;
      unsubAddresses = null;
      unsubOrders = null;
    };

    cleanupSubsRef.current = cleanupUserSubscriptions;

    const unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
      const eventVersion = ++authEventVersionRef.current;
      cleanupUserSubscriptions();

      if (!isMounted) return;
      setFirebaseUser(nextUser);

      if (!nextUser) {
        setProfile(null);
        setAddresses([]);
        setOrders([]);
        setLoading(false);
        return;
      }

      const fallbackProfile: UserProfile = {
        uid: nextUser.uid,
        name: nextUser.displayName || nextUser.email?.split("@")[0] || "Guest",
        email: nextUser.email || "",
        phone: "",
      };
      setProfile(fallbackProfile);

      // Ensure auth token is ready before attaching Firestore listeners
      try {
        await nextUser.getIdToken();
      } catch {
        // Proceed; listener error handlers will catch any auth issue safely
      }

      if (!isMounted || eventVersion !== authEventVersionRef.current) {
        return;
      }

      const userDocRef = doc(activeDb, "users", nextUser.uid);

      // Create profile document if missing (skip if registerWithEmail is handling creation)
      if (!isRegisteringRef.current && fallbackProfile.email) {
        try {
          const snap = await getDoc(userDocRef);
          if (
            isMounted &&
            eventVersion === authEventVersionRef.current &&
            !snap.exists()
          ) {
            await setDoc(userDocRef, {
              name: fallbackProfile.name,
              email: fallbackProfile.email.toLowerCase(),
              phone: "",
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch {
          // Non-fatal: handled cleanly if offline or rules still propagating
        }
      }

      if (!isMounted || eventVersion !== authEventVersionRef.current) {
        return;
      }

      unsubProfile = onSnapshot(
        userDocRef,
        (snapshot) => {
          if (!isMounted) return;
          if (snapshot.exists()) {
            const data = snapshot.data();
            setProfile({
              uid: nextUser.uid,
              name:
                typeof data.name === "string" && data.name
                  ? data.name
                  : fallbackProfile.name,
              email:
                typeof data.email === "string" && data.email
                  ? data.email
                  : fallbackProfile.email,
              phone: typeof data.phone === "string" ? data.phone : "",
            });
          }
        },
        () => {
          // Swallow transient permission/sign-out snapshot errors gracefully
        }
      );

      const addressesQuery = query(
        collection(activeDb, "users", nextUser.uid, "addresses"),
        orderBy("createdAt", "desc")
      );
      unsubAddresses = onSnapshot(
        addressesQuery,
        (snapshot) => {
          if (!isMounted) return;
          const nextAddresses: SavedAddress[] = snapshot.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              label: String(d.label ?? "Address"),
              street: String(d.street ?? ""),
              apt: typeof d.apt === "string" && d.apt ? d.apt : undefined,
              city: String(d.city ?? ""),
              state: String(d.state ?? ""),
              zipCode: String(d.zipCode ?? ""),
              isDefault: Boolean(d.isDefault),
            };
          });
          setAddresses(nextAddresses);
        },
        () => {
          // Swallow transient permission/sign-out snapshot errors gracefully
        }
      );

      const ordersQuery = query(
        collection(activeDb, "users", nextUser.uid, "orders"),
        orderBy("createdAt", "desc")
      );
      unsubOrders = onSnapshot(
        ordersQuery,
        (snapshot) => {
          if (!isMounted) return;
          const nextOrders: RecentOrder[] = snapshot.docs.map((docSnap) => {
            const d = docSnap.data();
            const rawStatus = String(d.status ?? "Preparing");
            const status: OrderStatus =
              rawStatus === "Ready for Pickup" ||
              rawStatus === "Completed" ||
              rawStatus === "Cancelled"
                ? rawStatus
                : "Preparing";

            return {
              id: docSnap.id,
              reference: String(d.reference ?? docSnap.id),
              date: formatTimestamp(d.createdAt as Timestamp | undefined),
              status,
              items: Array.isArray(d.items) ? (d.items as OrderLineItem[]) : [],
              total: typeof d.total === "number" ? d.total : 0,
              notes:
                typeof d.notes === "string" && d.notes ? d.notes : undefined,
            };
          });
          setOrders(nextOrders);
        },
        () => {
          // Swallow transient permission/sign-out snapshot errors gracefully
        }
      );

      setLoading(false);
    });

    return () => {
      isMounted = false;
      cleanupUserSubscriptions();
      unsubAuth();
    };
  }, []);

  const ensureReady = useCallback(() => {
    if (!auth || !db) {
      throw new Error(
        "Firebase is not configured yet. Add your NEXT_PUBLIC_FIREBASE_* keys to .env.local."
      );
    }
    return { activeAuth: auth, activeDb: db };
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      const { activeAuth } = ensureReady();
      await signInWithEmailAndPassword(activeAuth, email.trim(), password);
    },
    [ensureReady]
  );

  const signInWithGoogle = useCallback(async () => {
    const { activeAuth } = ensureReady();
    const provider = new GoogleAuthProvider();
    await signInWithPopup(activeAuth, provider);
  }, [ensureReady]);

  const registerWithEmail = useCallback(
    async (input: {
      name: string;
      email: string;
      phone: string;
      password: string;
    }) => {
      const { activeAuth, activeDb } = ensureReady();
      const cleanName = input.name.trim();
      const cleanEmail = input.email.trim().toLowerCase();
      const cleanPhone = input.phone.trim();

      isRegisteringRef.current = true;
      try {
        const credential = await createUserWithEmailAndPassword(
          activeAuth,
          cleanEmail,
          input.password
        );

        await updateProfile(credential.user, { displayName: cleanName });

        const userDocRef = doc(activeDb, "users", credential.user.uid);
        const existingSnap = await getDoc(userDocRef);

        if (existingSnap.exists()) {
          await updateDoc(userDocRef, {
            name: cleanName,
            phone: cleanPhone,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(userDocRef, {
            name: cleanName,
            email: cleanEmail,
            phone: cleanPhone,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } finally {
        isRegisteringRef.current = false;
      }
    },
    [ensureReady]
  );

  const sendPasswordReset = useCallback(
    async (email: string) => {
      const { activeAuth } = ensureReady();
      await sendPasswordResetEmail(activeAuth, email.trim());
    },
    [ensureReady]
  );

  const signOut = useCallback(async () => {
    const { activeAuth } = ensureReady();
    // Detach active Firestore listeners BEFORE revoking auth token
    authEventVersionRef.current += 1;
    cleanupSubsRef.current();
    await firebaseSignOut(activeAuth);
  }, [ensureReady]);

  const updateAccountProfile = useCallback(
    async (input: { name: string; phone: string; newPassword?: string }) => {
      const { activeDb } = ensureReady();
      if (!firebaseUser) {
        throw new Error("You must be signed in to update your account.");
      }

      const cleanName = input.name.trim();
      const cleanPhone = input.phone.trim();

      await updateProfile(firebaseUser, { displayName: cleanName });

      const userDocRef = doc(activeDb, "users", firebaseUser.uid);
      const snap = await getDoc(userDocRef);

      if (snap.exists()) {
        await updateDoc(userDocRef, {
          name: cleanName,
          phone: cleanPhone,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(userDocRef, {
          name: cleanName,
          email: (firebaseUser.email || "").toLowerCase(),
          phone: cleanPhone,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (input.newPassword) {
        await updatePassword(firebaseUser, input.newPassword);
      }
    },
    [ensureReady, firebaseUser]
  );

  const addAddress = useCallback(
    async (input: Omit<SavedAddress, "id">) => {
      const { activeDb } = ensureReady();
      if (!firebaseUser) return;

      const colRef = collection(
        activeDb,
        "users",
        firebaseUser.uid,
        "addresses"
      );
      const shouldBeDefault = input.isDefault || addresses.length === 0;

      if (shouldBeDefault && addresses.some((a) => a.isDefault)) {
        const batch = writeBatch(activeDb);
        for (const existing of addresses) {
          if (existing.isDefault) {
            batch.update(
              doc(
                activeDb,
                "users",
                firebaseUser.uid,
                "addresses",
                existing.id
              ),
              { isDefault: false, updatedAt: serverTimestamp() }
            );
          }
        }
        await batch.commit();
      }

      await addDoc(colRef, {
        label: input.label.trim(),
        street: input.street.trim(),
        apt: input.apt?.trim() ?? "",
        city: input.city.trim(),
        state: input.state.trim(),
        zipCode: input.zipCode.trim(),
        isDefault: shouldBeDefault,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    },
    [ensureReady, firebaseUser, addresses]
  );

  const removeAddress = useCallback(
    async (addressId: string) => {
      const { activeDb } = ensureReady();
      if (!firebaseUser) return;
      await deleteDoc(
        doc(activeDb, "users", firebaseUser.uid, "addresses", addressId)
      );
    },
    [ensureReady, firebaseUser]
  );

  const setDefaultAddress = useCallback(
    async (addressId: string) => {
      const { activeDb } = ensureReady();
      if (!firebaseUser) return;

      const batch = writeBatch(activeDb);
      for (const existing of addresses) {
        const nextDefault = existing.id === addressId;
        if (existing.isDefault !== nextDefault) {
          batch.update(
            doc(activeDb, "users", firebaseUser.uid, "addresses", existing.id),
            { isDefault: nextDefault, updatedAt: serverTimestamp() }
          );
        }
      }
      await batch.commit();
    },
    [ensureReady, firebaseUser, addresses]
  );

  const recordOrder = useCallback(
    async (input: RecordOrderInput) => {
      if (!db) return;

      const orderId = input.reference;
      const orderRef = doc(db, "orders", orderId);
      const cleanNotes = input.notes?.trim() ?? "";

      if (!input.skipStoreOrderWrite) {
        await setDoc(orderRef, {
          reference: input.reference,
          customerName: input.customerName.trim(),
          customerEmail: input.customerEmail.trim().toLowerCase(),
          customerPhone: input.customerPhone.trim(),
          fulfillment: input.fulfillment,
          timing: input.timing,
          deliveryAddress: input.deliveryAddress?.trim() ?? "",
          paymentMethod: input.paymentMethod,
          status: "Preparing",
          items: input.items,
          subtotal: input.subtotal,
          tax: input.tax,
          deliveryFee: input.deliveryFee,
          tip: input.tip,
          total: input.total,
          notes: cleanNotes,
          userId: firebaseUser?.uid ?? "",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (firebaseUser) {
        await setDoc(doc(db, "users", firebaseUser.uid, "orders", orderId), {
          reference: input.reference,
          status: "Preparing",
          items: input.items,
          total: input.total,
          notes: cleanNotes,
          createdAt: serverTimestamp(),
        });
      }
    },
    [firebaseUser]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      firebaseUser,
      profile,
      addresses,
      orders,
      loading,
      isConfigured: isFirebaseConfigured,
      signInWithEmail,
      signInWithGoogle,
      registerWithEmail,
      sendPasswordReset,
      signOut,
      updateAccountProfile,
      addAddress,
      removeAddress,
      setDefaultAddress,
      recordOrder,
    }),
    [
      firebaseUser,
      profile,
      addresses,
      orders,
      loading,
      signInWithEmail,
      signInWithGoogle,
      registerWithEmail,
      sendPasswordReset,
      signOut,
      updateAccountProfile,
      addAddress,
      removeAddress,
      setDefaultAddress,
      recordOrder,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
