"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

interface SquareTokenResult {
  status: string;
  token?: string;
  errors?: Array<{ message?: string; field?: string }>;
}

interface SquareCardInstance {
  attach: (selectorOrElement: string | HTMLElement) => Promise<void>;
  destroy: () => Promise<void>;
  tokenize: (
    verificationDetails?: Record<string, unknown>
  ) => Promise<SquareTokenResult>;
}

interface SquareWalletInstance {
  attach?: (
    selectorOrElement: string | HTMLElement,
    options?: Record<string, unknown>
  ) => Promise<void>;
  destroy: () => Promise<void>;
  tokenize: () => Promise<SquareTokenResult>;
}

interface SquarePaymentRequest {
  update: (details: Record<string, unknown>) => boolean;
}

interface SquarePaymentsClient {
  card: (options?: Record<string, unknown>) => Promise<SquareCardInstance>;
  paymentRequest: (details: Record<string, unknown>) => SquarePaymentRequest;
  applePay: (
    paymentRequest: SquarePaymentRequest
  ) => Promise<SquareWalletInstance>;
  googlePay: (
    paymentRequest: SquarePaymentRequest
  ) => Promise<SquareWalletInstance>;
}

declare global {
  interface Window {
    Square?: {
      payments: (
        applicationId: string,
        locationId: string
      ) => Promise<SquarePaymentsClient> | SquarePaymentsClient;
    };
  }
}

export interface SquareCardFormHandle {
  tokenizeCard: (buyer: {
    amount: string;
    name: string;
    email: string;
    phone: string;
  }) => Promise<{ sourceId: string }>;
}

interface SquareCardFormProps {
  applicationId: string;
  locationId: string;
  sdkUrl: string;
  totalAmount: number;
  disabled?: boolean;
  onWalletToken: (sourceId: string) => void;
  onWalletError: (message: string) => void;
}

const scriptPromises = new Map<string, Promise<void>>();

function loadSquareSdk(sdkUrl: string): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Square SDK requires a browser."));
  }
  if (window.Square) return Promise.resolve();

  const existing = scriptPromises.get(sdkUrl);
  if (existing) return existing;

  const promise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = sdkUrl;
    script.async = true;
    script.onload = () => {
      if (window.Square) {
        resolve();
      } else {
        reject(new Error("Square Payments SDK loaded but did not initialize."));
      }
    };
    script.onerror = () => {
      scriptPromises.delete(sdkUrl);
      reject(new Error("Unable to load Square Payments SDK. Please refresh."));
    };
    document.head.appendChild(script);
  });

  scriptPromises.set(sdkUrl, promise);
  return promise;
}

function splitName(fullName: string): { givenName: string; familyName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { givenName: "Guest", familyName: "" };
  if (parts.length === 1) return { givenName: parts[0], familyName: "" };
  return { givenName: parts[0], familyName: parts.slice(1).join(" ") };
}

const SquareCardForm = forwardRef<SquareCardFormHandle, SquareCardFormProps>(
  function SquareCardForm(
    {
      applicationId,
      locationId,
      sdkUrl,
      totalAmount,
      disabled,
      onWalletToken,
      onWalletError,
    },
    ref
  ) {
    const cardContainerRef = useRef<HTMLDivElement | null>(null);
    const googlePayContainerRef = useRef<HTMLDivElement | null>(null);
    const cardInstanceRef = useRef<SquareCardInstance | null>(null);
    const applePayRef = useRef<SquareWalletInstance | null>(null);
    const googlePayRef = useRef<SquareWalletInstance | null>(null);
    const paymentRequestRef = useRef<SquarePaymentRequest | null>(null);

    const onWalletTokenRef = useRef(onWalletToken);
    const onWalletErrorRef = useRef(onWalletError);
    useEffect(() => {
      onWalletTokenRef.current = onWalletToken;
      onWalletErrorRef.current = onWalletError;
    }, [onWalletToken, onWalletError]);

    const [ready, setReady] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [applePayAvailable, setApplePayAvailable] = useState(false);
    const [googlePayAvailable, setGooglePayAvailable] = useState(false);

    // Keep digital wallet amount in sync when tip or cart items change
    useEffect(() => {
      if (!paymentRequestRef.current) return;
      try {
        paymentRequestRef.current.update({
          total: {
            amount: totalAmount.toFixed(2),
            label: "Taco Queen",
          },
        });
      } catch {
        // Ignore if payment request update isn't supported yet
      }
    }, [totalAmount]);

    useEffect(() => {
      let cancelled = false;
      let localCard: SquareCardInstance | null = null;
      let localApplePay: SquareWalletInstance | null = null;
      let localGooglePay: SquareWalletInstance | null = null;
      let googlePayClickTarget: HTMLDivElement | null = null;

      async function handleGooglePayClick() {
        if (!localGooglePay) return;
        try {
          const result = await localGooglePay.tokenize();
          if (result.status === "OK" && result.token) {
            onWalletTokenRef.current(result.token);
          } else {
            const msg =
              result.errors?.[0]?.message ||
              "Google Pay authorization was cancelled.";
            onWalletErrorRef.current(msg);
          }
        } catch (err) {
          onWalletErrorRef.current(
            err instanceof Error
              ? err.message
              : "Google Pay authorization failed."
          );
        }
      }

      async function initSquare() {
        setReady(false);
        setLoadError(null);
        setApplePayAvailable(false);
        setGooglePayAvailable(false);

        try {
          await loadSquareSdk(sdkUrl);
          if (cancelled || !window.Square || !cardContainerRef.current) return;

          const payments = await window.Square.payments(
            applicationId,
            locationId
          );
          if (cancelled || !cardContainerRef.current) return;

          // Clear container before attaching
          cardContainerRef.current.innerHTML = "";

          localCard = await payments.card({
            style: {
              ".input-container": {
                borderColor: "rgba(249, 168, 212, 0.7)",
                borderRadius: "0px",
              },
              ".input-container.is-focus": {
                borderColor: "#ff6fb8",
              },
              ".input-container.is-error": {
                borderColor: "#e11d48",
              },
              input: {
                backgroundColor: "#ffffff",
                color: "#1f1319",
                fontSize: "14px",
              },
              "input::placeholder": {
                color: "#6b5360",
              },
            },
          });

          await localCard.attach(cardContainerRef.current);
          if (cancelled) {
            await localCard.destroy().catch(() => {});
            return;
          }
          cardInstanceRef.current = localCard;
          setReady(true);

          // Optional Digital Wallets (Apple Pay & Google Pay)
          const pr = payments.paymentRequest({
            countryCode: "US",
            currencyCode: "USD",
            total: {
              amount: totalAmount.toFixed(2),
              label: "Taco Queen",
            },
          });
          paymentRequestRef.current = pr;

          // Apple Pay (available on Safari / iOS once domain is verified in Square)
          try {
            localApplePay = await payments.applePay(pr);
            if (!cancelled) {
              applePayRef.current = localApplePay;
              setApplePayAvailable(true);
            }
          } catch {
            // Browser/domain doesn't support Apple Pay — silently skip
          }

          // Google Pay
          try {
            if (googlePayContainerRef.current) {
              googlePayContainerRef.current.innerHTML = "";
              localGooglePay = await payments.googlePay(pr);
              if (localGooglePay.attach) {
                await localGooglePay.attach(googlePayContainerRef.current, {
                  buttonColor: "black",
                  buttonType: "pay",
                  buttonSizeMode: "fill",
                });
                if (!cancelled) {
                  googlePayRef.current = localGooglePay;
                  googlePayClickTarget = googlePayContainerRef.current;
                  googlePayClickTarget.addEventListener(
                    "click",
                    handleGooglePayClick
                  );
                  setGooglePayAvailable(true);
                }
              }
            }
          } catch {
            // Browser doesn't support Google Pay — silently skip
          }
        } catch (err) {
          if (!cancelled) {
            setLoadError(
              err instanceof Error
                ? err.message
                : "Could not initialize card payment form."
            );
          }
        }
      }

      void initSquare();

      return () => {
        cancelled = true;
        cardInstanceRef.current = null;
        applePayRef.current = null;
        googlePayRef.current = null;
        paymentRequestRef.current = null;
        if (googlePayClickTarget) {
          googlePayClickTarget.removeEventListener(
            "click",
            handleGooglePayClick
          );
        }
        if (localCard) void localCard.destroy().catch(() => {});
        if (localApplePay) void localApplePay.destroy().catch(() => {});
        if (localGooglePay) void localGooglePay.destroy().catch(() => {});
      };
      // Re-init only when Square credentials or SDK URL change
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [applicationId, locationId, sdkUrl]);

    useImperativeHandle(ref, () => ({
      async tokenizeCard(buyer) {
        const card = cardInstanceRef.current;
        if (!card) {
          throw new Error(
            "Card input is still loading. Please wait a moment and try again."
          );
        }

        const { givenName, familyName } = splitName(buyer.name);
        const verificationDetails = {
          amount: buyer.amount,
          currencyCode: "USD",
          intent: "CHARGE",
          customerInitiated: true,
          sellerKeyedIn: false,
          billingContact: {
            givenName,
            ...(familyName ? { familyName } : {}),
            ...(buyer.email ? { email: buyer.email } : {}),
            ...(buyer.phone ? { phone: buyer.phone } : {}),
            countryCode: "US",
          },
        };

        const result = await card.tokenize(verificationDetails);
        if (result.status !== "OK" || !result.token) {
          const message =
            result.errors?.map((e) => e.message).filter(Boolean).join(" ") ||
            "Please check your card number, expiration date, CVV, and ZIP code.";
          throw new Error(message);
        }

        return { sourceId: result.token };
      },
    }));

    async function handleApplePayClick() {
      if (!applePayRef.current || disabled) return;
      try {
        const result = await applePayRef.current.tokenize();
        if (result.status === "OK" && result.token) {
          onWalletTokenRef.current(result.token);
        } else {
          onWalletErrorRef.current(
            result.errors?.[0]?.message ||
              "Apple Pay authorization was cancelled."
          );
        }
      } catch (err) {
        onWalletErrorRef.current(
          err instanceof Error ? err.message : "Apple Pay authorization failed."
        );
      }
    }

    return (
      <div className="mt-5 space-y-4 border border-queen-rose/40 bg-queen-blush/25 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <p className="font-display text-xs font-bold uppercase tracking-wider text-queen-dark">
            Card Details
          </p>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-queen-muted">
            <svg
              className="h-3.5 w-3.5 text-emerald-600"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.2}
              aria-hidden="true"
            >
              <rect width="18" height="11" x="3" y="11" rx="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            Encrypted by Square
          </span>
        </div>

        {/* Express Digital Wallets (shown automatically when browser supports them) */}
        {(applePayAvailable || googlePayAvailable) && (
          <div className="space-y-2.5">
            {applePayAvailable && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => void handleApplePayClick()}
                className="flex h-12 w-full items-center justify-center rounded-none bg-black px-5 font-display text-sm font-bold tracking-wide text-white transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                Pay with Apple Pay
              </button>
            )}
            <div
              ref={googlePayContainerRef}
              className={googlePayAvailable ? "min-h-12 w-full" : "hidden"}
            />
            <div className="flex items-center gap-3 pt-1">
              <div className="h-px flex-1 bg-queen-rose/40" />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-queen-muted">
                Or pay with card
              </span>
              <div className="h-px flex-1 bg-queen-rose/40" />
            </div>
          </div>
        )}

        {/* Hidden Google Pay mount container before detection completes */}
        {!applePayAvailable && !googlePayAvailable && (
          <div ref={googlePayContainerRef} className="hidden" />
        )}

        {loadError ? (
          <div className="rounded-none border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
            {loadError}
          </div>
        ) : (
          <>
            {!ready && (
              <div className="h-14 w-full animate-pulse bg-white/80" />
            )}
            <div
              ref={cardContainerRef}
              className={ready ? "min-h-[88px] w-full" : "h-0 overflow-hidden"}
            />
          </>
        )}
      </div>
    );
  }
);

export default SquareCardForm;
