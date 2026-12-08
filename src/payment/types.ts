import {
  StripeCaptureMethod,
  StripeCheckoutMode,
  StripeCheckoutSessionStatus,
  StripePaymentIntentStatus,
  StripeRefundStatus,
  StripeSetupIntentStatus,
  StripeSetupIntentUsage,
} from './enums.js';
import { Gateway } from './responses.js';

/**
 * Public, camelCase domain model for the Stripe gateway
 * (docs/payment-gateways/stripe.md), confirmed field-for-field against
 * `backend/internal/modules/stripe/dto/dto.go`'s `*Response` structs. Wire
 * (snake_case) shapes and the normalization functions that produce these
 * types live in responses.ts, exactly like the rest of this module.
 */

/**
 * Optional per-call options accepted as the trailing argument of every
 * mutating/lookup method in this module (WaafiPay and Stripe alike) —
 * `purchase()`, `paymentIntents.create()`, `refunds.create()`, etc.
 *
 * `signal` is forwarded to the shared `HttpClient`'s underlying `fetch()`
 * call (`RequestOptions.signal` in `src/types/common.ts`), letting callers
 * cancel an in-flight payment request the same way they would cancel any
 * other `fetch` — e.g. `AbortSignal.timeout(5000)`, or a controller tied to
 * component unmount/navigation. Supplying `signal` replaces this SDK's
 * default per-request timeout with the caller's own signal, matching the
 * existing `HttpClient.send()` behavior used by every other module.
 *
 * This is purely additive — every method already worked with this
 * parameter omitted, and continues to.
 */
export interface CallOptions {
  /** Aborts the request early, e.g. `controller.abort()` on unmount, or `AbortSignal.timeout(ms)`. */
  signal?: AbortSignal;
  /**
   * Sent as the `Idempotency-Key` header (0.5.4). The backend uses it for
   * refund, reversal, commit and cancel (WaafiPay) and Stripe refunds: reuse
   * the same key to retry one of those safely. Purchases, holds and HPP
   * sessions are de-duplicated by `referenceId` alone. For Stripe refunds the
   * SDK generates a key per call when none is given.
   */
  idempotencyKey?: string;
}

/** Alias matching the mission's requested `StripeGateway` type name — `payment.gateway.get({ gateway: 'stripe' })` and `payment.stripe.gateway.get()` both resolve to the same shared `Gateway` shape (`publishableKey` populated for Stripe). */
export type StripeGateway = Gateway;

/** `dto.PaymentIntentResponse` — returned by `paymentIntents.create()/get()/capture()/cancel()`. */
export interface PaymentIntent {
  id: string;
  stripePaymentIntentId: string;
  /** Only present on `create()` — the secret Flutter/web passes to `initPaymentSheet()`. */
  clientSecret?: string;
  status: StripePaymentIntentStatus;
  amountMinor: number;
  currency: string;
  orderId: string;
  customerId?: string;
  captureMethod: StripeCaptureMethod;
  description?: string;
  metadata?: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

/** `dto.CustomerResponse` — returned by `customers.create()/get()`. */
export interface Customer {
  id: string;
  stripeCustomerId: string;
  email: string;
  name: string;
  internalUserId?: string;
  metadata?: Record<string, string>;
  createdAt: string;
}

/** `dto.SetupIntentResponse` — returned by `setupIntents.create()`. */
export interface SetupIntent {
  id: string;
  stripeSetupIntentId: string;
  clientSecret: string;
  status: StripeSetupIntentStatus;
  stripeCustomerId?: string;
  usage: StripeSetupIntentUsage;
  createdAt: string;
}

/** A single Checkout Session line item — `dto.LineItemRequest`. */
export interface LineItem {
  priceId: string;
  quantity: number;
}

/** `dto.CheckoutSessionResponse` — returned by `checkout.create()`. */
export interface CheckoutSession {
  id: string;
  stripeCheckoutSessionId: string;
  url: string;
  status: StripeCheckoutSessionStatus;
  mode: StripeCheckoutMode;
  amountTotal: number;
  currency?: string;
  stripeCustomerId?: string;
  createdAt: string;
}

/** `dto.RefundResponse` — returned by `refunds.create()`. */
export interface Refund {
  id: string;
  stripeRefundId: string;
  stripePaymentIntentId: string;
  amountMinor: number;
  currency: string;
  status: StripeRefundStatus;
  reason?: string;
  createdAt: string;
}

/**
 * Options accepted by `polling.wait()`/`polling.watch()`
 * (docs/payment-gateways/stripe.md §11 "Payment Confirmation — Polling").
 * Defaults reproduce the doc's own recommended cadence: 5-second interval,
 * 12 attempts (60s total).
 */
export interface PollingOptions {
  /** Milliseconds between polls. Defaults to `5000`. */
  intervalMs?: number;
  /** Maximum number of `GET` polls before giving up. Defaults to `12`. */
  maxAttempts?: number;
  /** Aborts polling early, e.g. on component unmount. */
  signal?: AbortSignal;
}

/**
 * The outcome of `polling.wait()` — a pure client-side convenience over
 * repeated `paymentIntents.get()` calls (docs/payment-gateways/stripe.md
 * §11 "Payment Confirmation — Polling"). Never a network response shape
 * itself.
 */
export interface PollingResult {
  /** The final PaymentIntent snapshot when polling stopped. */
  paymentIntent: PaymentIntent;
  /** `true` if polling stopped because a terminal status (`succeeded`/`canceled`) was reached; `false` if it stopped because the configured timeout elapsed. */
  settled: boolean;
  /** Number of `GET` polls actually performed. */
  attempts: number;
}
