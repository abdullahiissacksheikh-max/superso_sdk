import {
  PaymentEnvironment,
  PaymentGatewayName,
  StripeCaptureMethod,
  StripeCheckoutMode,
  StripeRefundReason,
  StripeSetupIntentUsage,
} from './enums.js';

/**
 * Wire/public request shapes for every real `/payment/*` SDK route,
 * confirmed field-for-field against
 * `backend/internal/modules/payment/dto/sdk_request_dto.go`'s flexible
 * `SDK*Request` structs (each accepts several field aliases and
 * normalizes them server-side — this SDK always sends the canonical,
 * documented field name so there is exactly one way to call each method).
 *
 * IMPORTANT — `merchant_uid`/`api_user_id` are NOT request fields. Some
 * documentation examples show them in a purchase request body, but the
 * real backend's canonical request DTOs
 * (`backend/internal/modules/payment/dto/dto.go`) never accept them —
 * `merchant_uid`/`api_user_id`/`api_key` are gateway-level WaafiPay
 * credentials configured once via the Admin Dashboard ("Save gateway"),
 * not per-request fields. Including them in a purchase request would be
 * silently ignored by the server (Go's JSON unmarshaling drops unknown
 * fields) — so they are intentionally omitted here rather than shipping
 * fields that look meaningful but do nothing.
 */

/**
 * A protected database document that holds the trusted price (0.5.4,
 * backend ARCH-07). The server reads `amount` (WaafiPay, major units) or
 * `amount_minor` (Stripe), optional `currency`, optional `user_id` (must be
 * the signed-in caller) and `paid` from it; the client amount is ignored.
 * The collection's rules must deny create/update/delete to end users,
 * otherwise the server answers `422 ORDER_NOT_PAYABLE`.
 */
export interface OrderReference {
  collection: string;
  docId: string;
}

/** `POST /v1/payment/purchase` — direct mobile-money charge. */
export interface PurchaseRequest {
  /** WaafiPay wallet/phone number to charge (e.g. `"252615000000"`). Sent as `account_no`. */
  accountNo: string;
  /** Required unless `order` is given (then the server takes the amount from the order). */
  amount?: number;
  /** Trusted amount from a protected order document (0.5.4). */
  order?: OrderReference;
  /**
   * ISO 4217 currency code, e.g. `"USD"`, `"SOS"`. Optional — the backend is
   * the single source of truth for currency: when omitted, it resolves the
   * merchant's configured gateway currency, falling back to `"USD"` if the
   * merchant hasn't set one. Only pass this if you need to override that
   * resolution for a specific request.
   */
  currency?: string;
  /** Merchant-supplied invoice identifier. Sent as `invoice_id`; also satisfies the server's `reference_id` fallback when `referenceId` is omitted. */
  invoiceId?: string;
  /** Merchant-supplied reference identifier. Sent as `reference_id`. */
  referenceId?: string;
  description?: string;
}

/** `POST /v1/payment/reversal` — reverse a purchase within 24 hours. */
export interface ReversalRequest {
  transactionId: string;
  description?: string;
}

/** `POST /v1/payment/preauthorize` — reserve funds without deducting them. */
export interface PreauthorizeRequest {
  accountNo: string;
  /** Required unless `order` is given. */
  amount?: number;
  /** Trusted amount from a protected order document (0.5.4). */
  order?: OrderReference;
  /**
   * ISO 4217 currency code, e.g. `"USD"`, `"SOS"`. Optional — the backend
   * resolves the merchant's configured gateway currency when omitted,
   * falling back to `"USD"`.
   */
  currency?: string;
  referenceId?: string;
  description?: string;
}

/** `POST /v1/payment/commit` — capture a preauthorized hold. */
export interface CommitRequest {
  transactionId: string;
  description?: string;
}

/** `POST /v1/payment/cancel` — release a preauthorized hold. */
export interface CancelRequest {
  transactionId: string;
  description?: string;
}

/** `POST /v1/payment/hpp/purchase` — create a Hosted Payment Page session. */
export interface HPPPurchaseRequest {
  accountNo: string;
  /** Required unless `order` is given. */
  amount?: number;
  /** Trusted amount from a protected order document (0.5.4). */
  order?: OrderReference;
  /**
   * ISO 4217 currency code, e.g. `"USD"`, `"SOS"`. Optional — the backend
   * resolves the merchant's configured gateway currency when omitted,
   * falling back to `"USD"`.
   */
  currency?: string;
  invoiceId?: string;
  referenceId?: string;
  description?: string;
  successCallbackUrl?: string;
  failureCallbackUrl?: string;
}

/**
 * `POST /v1/payment/refund` — full or partial refund of a completed
 * transaction. Exposed as `payment.hpp.refund()` per the mission's
 * requested namespace (the route's own doc comment in
 * `sdk_payment_routes.go` describes it as "full or partial refund via
 * HPP") — the real path is `/payment/refund`, NOT `/payment/hpp/refund`
 * as some documentation examples suggest; confirmed directly against the
 * registered Fiber route.
 */
export interface HPPRefundRequest {
  transactionId?: string;
  referenceId?: string;
  amount?: number;
  description?: string;
}

/** `GET /v1/payment/status` — live status lookup. At least one of `referenceId`/`transactionId` is required. */
export interface StatusLookupParams {
  referenceId?: string;
  transactionId?: string;
}

/** `GET /v1/payment/gateway` — optional gateway selector. Omit to use the server's backward-compatible WaafiPay → Stripe priority. */
export interface GatewayQueryParams {
  gateway?: PaymentGatewayName;
}

/**
 * Reference type only — matches the Admin Dashboard's "Save gateway"
 * request body (`POST /api/v1/projects/:projectId/payment/gateway`, JWT
 * auth). Not sendable through this SDK: gateway configuration is Admin-
 * Dashboard-only. Kept here purely for documentation/typing parity with
 * docs/payment-gateways/waafipay.md's "Save gateway — request body".
 */
export interface AdminSaveGatewayRequest {
  merchant_uid: string;
  api_user_id: string;
  api_key: string;
  api_url?: string;
  store_id: string;
  hpp_key: string;
  environment: PaymentEnvironment;
}

// ── Stripe requests ──────────────────────────────────────────────────────
//
// Confirmed field-for-field against
// `backend/internal/modules/stripe/dto/dto.go`'s `Create*Request` structs
// and the real registered routes in
// `backend/internal/modules/stripe/sdk/routes/sdk_routes.go`.

/** `POST /v1/stripe/payment-intents`. */
export interface PaymentIntentRequest {
  /** Required unless `order` is given (then the server reads `amount_minor` from the order). */
  amountMinor?: number;
  /** Trusted amount from a protected order document (0.5.4). */
  order?: OrderReference;
  /**
   * ISO 4217 currency code, e.g. `"usd"`, `"eur"`. Optional — the backend
   * resolves the merchant's configured gateway currency when omitted,
   * falling back to `"usd"`.
   */
  currency?: string;
  orderId: string;
  /** Stripe `cus_...` — attach to a saved customer for saved-card flows. */
  customerId?: string;
  /** `"automatic"` (default) or `"manual"` — manual requires a later `capture()` call. */
  captureMethod?: StripeCaptureMethod;
  description?: string;
  metadata?: Record<string, string>;
}

/** `POST /v1/stripe/payment-intents/:piId/capture`. The Stripe PaymentIntent ID is passed as the method's own `piId` argument, not a request body field — confirmed against `sdk_handler.go`'s `CapturePaymentIntent`, which fills `stripe_payment_intent_id` from the URL path itself. */
export interface CapturePaymentIntentRequest {
  /** Partial capture amount, in minor units. Omit for a full capture. */
  amountToCapture?: number;
}

/** `POST /v1/stripe/customers`. */
export interface CreateCustomerRequest {
  email?: string;
  name?: string;
  /** Stored in Stripe metadata — your own user ID, for reconciliation. */
  internalUserId?: string;
  metadata?: Record<string, string>;
}

/** `POST /v1/stripe/setup-intents`. */
export interface CreateSetupIntentRequest {
  /** Stripe `cus_...` to attach the saved card to. */
  stripeCustomerId?: string;
  /** `"off_session"` (default) triggers stronger upfront authentication since the bank can't be asked again later; `"on_session"` is used when the customer is present for the future charge. */
  usage?: StripeSetupIntentUsage;
}

/** A single Checkout Session line item — `POST /v1/stripe/checkout-sessions`'s `line_items` array entry. */
export interface LineItemInput {
  /** Stripe Price object ID. */
  priceId: string;
  quantity: number;
}

/** `POST /v1/stripe/checkout-sessions`. */
export interface CreateCheckoutSessionRequest {
  mode: StripeCheckoutMode;
  lineItems: LineItemInput[];
  successUrl: string;
  cancelUrl: string;
  /** Stripe `cus_...` to prefill customer details. */
  customerId?: string;
  metadata?: Record<string, string>;
}

/** `POST /v1/stripe/refund`. */
export interface CreateRefundRequest {
  /** Stripe PaymentIntent ID (`pi_...`) to refund. */
  stripePaymentIntentId: string;
  /** Your own order ID — used as the idempotency key. */
  orderId: string;
  /** Partial refund amount, in minor units. Omit for a full refund. */
  amountMinor?: number;
  reason?: StripeRefundReason;
}
