import {
  PaymentEnvironment,
  PaymentGatewayName,
  PaymentOperation,
  PaymentStatus,
  StripeCaptureMethod,
  StripeCheckoutMode,
  StripeCheckoutSessionStatus,
  StripePaymentIntentStatus,
  StripeRefundStatus,
  StripeSetupIntentStatus,
  StripeSetupIntentUsage,
} from './enums.js';
import { CheckoutSession, Customer, PaymentIntent, Refund, SetupIntent } from './types.js';

/**
 * Response shapes for every real `/payment/*` SDK route, confirmed
 * field-for-field against
 * `backend/internal/modules/payment/dto/dto.go` (`PaymentResult`,
 * `PublicGatewayResponse`) and `model/models.go` (`PaymentTransaction`).
 */

/**
 * `GET /v1/payment/gateway` — public gateway configuration, exactly as
 * returned to external SDKs (`dto.PublicGatewayResponse`). No API keys,
 * HPP keys, or merchant credentials are ever included — `publishableKey`
 * is populated for Stripe only, since it is designed to be public.
 */
export interface Gateway {
  active: boolean;
  gateway: PaymentGatewayName;
  environment: PaymentEnvironment;
  /** Stripe only — safe to use client-side. Never present for WaafiPay. */
  publishableKey?: string;
}

/**
 * The result of every mutating payment operation (purchase, reversal,
 * refund, preauthorize, commit, cancel, HPP purchase) and the status
 * lookup — all backed by the same `dto.PaymentResult` on the wire. Not
 * every field is populated for every operation (e.g. `hppUrl` only for
 * `hpp.purchase()`); optional fields reflect the backend's own
 * `omitempty` tags.
 */
export interface PaymentResult {
  status: PaymentStatus;
  transactionId?: string;
  referenceId?: string;
  orderId?: string;
  amount?: number;
  currency?: string;
  accountNo?: string;
  /** Present only for `hpp.purchase()` — the URL to redirect the customer to. */
  hppUrl?: string;
  /** Present only for `hpp.purchase()` — a direct payment link, when the gateway returns one. */
  directPaymentLink?: string;
  description?: string;
  /**
   * WaafiPay's own `responseCode` (e.g. `"2001"`, `"5001"`), verbatim, when
   * the gateway returned a parseable response — including on declines and
   * failures. Confirmed against `dto.PaymentResult.ProviderResponseCode`
   * (`backend/internal/modules/payment/dto/dto.go`). Use this instead of
   * `raw` to inspect the actual gateway reason code, e.g. to distinguish a
   * generic decline from a specific business-rule rejection.
   */
  providerResponseCode?: string;
  /** WaafiPay's own `errorCode` (e.g. `"E10101"`), verbatim. See `providerResponseCode`. */
  providerErrorCode?: string;
  /**
   * The raw HTTP status code of the gateway call itself. WaafiPay normally
   * returns `200` even for business-logic declines, so a non-200 value here
   * usually indicates a transport/auth-level failure rather than an
   * ordinary decline.
   */
  httpStatus?: number;
  /** Raw, gateway-specific fields not otherwise modeled above. */
  raw?: Record<string, unknown>;
  /** True when the server returned the stored result of an earlier identical request (no new charge; 0.5.4). */
  idempotentReplay?: boolean;
}

/** Alias matching the mission's requested `PurchaseResponse` type name — `purchase()` returns exactly a `PaymentResult`. */
export type PurchaseResponse = PaymentResult;

/** Alias matching the mission's requested `HPPPurchase` type name — `hpp.purchase()` returns exactly a `PaymentResult` (with `hppUrl` populated). */
export type HPPPurchase = PaymentResult;

/** Alias matching the mission's requested `HPPRefund` type name — `hpp.refund()` returns exactly a `PaymentResult`. */
export type HPPRefund = PaymentResult;

/** `GET /v1/payment/transaction/:id` — the full stored transaction record (`model.PaymentTransaction`). */
export interface Transaction {
  id: string;
  projectId: string;
  gatewayId?: string;
  gateway: string;
  operation: PaymentOperation;
  referenceId: string;
  transactionId: string;
  orderId: string;
  amount?: number;
  currency: string;
  accountNo: string;
  description: string;
  status: PaymentStatus;
  errorCode: string;
  errorMessage: string;
  rawResponse: Record<string, unknown>;
  createdAt: string;
}

// ── Wire shapes + normalization ─────────────────────────────────────────
//
// The backend's `dto.PaymentResult`/`model.PaymentTransaction` use
// snake_case JSON field names. Normalizing them into the camelCase public
// types above happens in exactly these two functions — no other file in
// this module reshapes a wire response itself.

/** Raw wire shape of `dto.PaymentResult`, exactly as returned by purchase/reversal/refund/preauthorize/commit/cancel/hpp.purchase/status. */
export interface PaymentResultBody {
  status: PaymentStatus;
  transaction_id?: string;
  reference_id?: string;
  order_id?: string;
  amount?: number;
  currency?: string;
  phone?: string;
  hpp_url?: string;
  direct_payment_link?: string;
  description?: string;
  provider_response_code?: string;
  provider_error_code?: string;
  http_status?: number;
  raw?: Record<string, unknown>;
  idempotent_replay?: boolean;
}

/** Raw wire shape of `model.PaymentTransaction`, exactly as returned by `GET /v1/payment/transaction/:id`. */
export interface TransactionBody {
  id: string;
  project_id: string;
  gateway_id?: string;
  gateway: string;
  operation: PaymentOperation;
  reference_id: string;
  transaction_id: string;
  order_id: string;
  amount?: number;
  currency: string;
  phone: string;
  description: string;
  status: PaymentStatus;
  error_code: string;
  error_message: string;
  raw_response: Record<string, unknown>;
  created_at: string;
}

/** The ONE place `PaymentResultBody` (wire, snake_case) is converted into the public `PaymentResult` (camelCase). */
export function normalizePaymentResult(body: PaymentResultBody): PaymentResult {
  return {
    status: body.status,
    transactionId: body.transaction_id,
    referenceId: body.reference_id,
    orderId: body.order_id,
    amount: body.amount,
    currency: body.currency,
    accountNo: body.phone,
    hppUrl: body.hpp_url,
    directPaymentLink: body.direct_payment_link,
    description: body.description,
    providerResponseCode: body.provider_response_code,
    providerErrorCode: body.provider_error_code,
    httpStatus: body.http_status,
    raw: body.raw,
    idempotentReplay: body.idempotent_replay,
  };
}

/** The ONE place `TransactionBody` (wire, snake_case) is converted into the public `Transaction` (camelCase). */
export function normalizeTransaction(body: TransactionBody): Transaction {
  return {
    id: body.id,
    projectId: body.project_id,
    gatewayId: body.gateway_id,
    gateway: body.gateway,
    operation: body.operation,
    referenceId: body.reference_id,
    transactionId: body.transaction_id,
    orderId: body.order_id,
    amount: body.amount,
    currency: body.currency,
    accountNo: body.phone,
    description: body.description,
    status: body.status,
    errorCode: body.error_code,
    errorMessage: body.error_message,
    rawResponse: body.raw_response,
    createdAt: body.created_at,
  };
}

// ── Stripe wire shapes + normalization ──────────────────────────────────
//
// Confirmed field-for-field against
// `backend/internal/modules/stripe/dto/dto.go`'s `*Response` structs. Same
// pattern as the WaafiPay section above: one wire (`*Body`) interface and
// one `normalize*()` function per resource, converting snake_case to the
// camelCase public types in types.ts. No other file in this module
// reshapes a Stripe wire response itself.

/** Raw wire shape of `dto.PaymentIntentResponse`. */
export interface PaymentIntentBody {
  id: string;
  stripe_pi_id: string;
  client_secret?: string;
  status: StripePaymentIntentStatus;
  amount_minor: number;
  currency: string;
  order_id: string;
  customer_id?: string;
  capture_method: StripeCaptureMethod;
  description?: string;
  metadata?: Record<string, string>;
  created_at: string;
  updated_at: string;
}

/** Raw wire shape of `dto.CustomerResponse`. */
export interface CustomerBody {
  id: string;
  stripe_customer_id: string;
  email: string;
  name: string;
  internal_user_id?: string;
  metadata?: Record<string, string>;
  created_at: string;
}

/** Raw wire shape of `dto.SetupIntentResponse`. */
export interface SetupIntentBody {
  id: string;
  stripe_si_id: string;
  client_secret: string;
  status: StripeSetupIntentStatus;
  stripe_customer_id?: string;
  usage: StripeSetupIntentUsage;
  created_at: string;
}

/** Raw wire shape of `dto.CheckoutSessionResponse`. */
export interface CheckoutSessionBody {
  id: string;
  stripe_cs_id: string;
  url: string;
  status: StripeCheckoutSessionStatus;
  mode: StripeCheckoutMode;
  amount_total: number;
  currency?: string;
  stripe_customer_id?: string;
  created_at: string;
}

/** Raw wire shape of `dto.RefundResponse`. */
export interface RefundBody {
  id: string;
  stripe_refund_id: string;
  stripe_pi_id: string;
  amount_minor: number;
  currency: string;
  status: StripeRefundStatus;
  reason?: string;
  created_at: string;
}

/** The ONE place `PaymentIntentBody` (wire) is converted into the public `PaymentIntent` (camelCase). */
export function normalizePaymentIntent(body: PaymentIntentBody): PaymentIntent {
  return {
    id: body.id,
    stripePaymentIntentId: body.stripe_pi_id,
    clientSecret: body.client_secret,
    status: body.status,
    amountMinor: body.amount_minor,
    currency: body.currency,
    orderId: body.order_id,
    customerId: body.customer_id,
    captureMethod: body.capture_method,
    description: body.description,
    metadata: body.metadata,
    createdAt: body.created_at,
    updatedAt: body.updated_at,
  };
}

/** The ONE place `CustomerBody` (wire) is converted into the public `Customer` (camelCase). */
export function normalizeCustomer(body: CustomerBody): Customer {
  return {
    id: body.id,
    stripeCustomerId: body.stripe_customer_id,
    email: body.email,
    name: body.name,
    internalUserId: body.internal_user_id,
    metadata: body.metadata,
    createdAt: body.created_at,
  };
}

/** The ONE place `SetupIntentBody` (wire) is converted into the public `SetupIntent` (camelCase). */
export function normalizeSetupIntent(body: SetupIntentBody): SetupIntent {
  return {
    id: body.id,
    stripeSetupIntentId: body.stripe_si_id,
    clientSecret: body.client_secret,
    status: body.status,
    stripeCustomerId: body.stripe_customer_id,
    usage: body.usage,
    createdAt: body.created_at,
  };
}

/** The ONE place `CheckoutSessionBody` (wire) is converted into the public `CheckoutSession` (camelCase). */
export function normalizeCheckoutSession(body: CheckoutSessionBody): CheckoutSession {
  return {
    id: body.id,
    stripeCheckoutSessionId: body.stripe_cs_id,
    url: body.url,
    status: body.status,
    mode: body.mode,
    amountTotal: body.amount_total,
    currency: body.currency,
    stripeCustomerId: body.stripe_customer_id,
    createdAt: body.created_at,
  };
}

/** The ONE place `RefundBody` (wire) is converted into the public `Refund` (camelCase). */
export function normalizeRefund(body: RefundBody): Refund {
  return {
    id: body.id,
    stripeRefundId: body.stripe_refund_id,
    stripePaymentIntentId: body.stripe_pi_id,
    amountMinor: body.amount_minor,
    currency: body.currency,
    status: body.status,
    reason: body.reason,
    createdAt: body.created_at,
  };
}
