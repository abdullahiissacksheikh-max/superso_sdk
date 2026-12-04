/**
 * String-literal unions documented in docs/payment-gateways/waafipay.md,
 * confirmed against `backend/internal/modules/payment/model/models.go`.
 * Kept open (`| (string & {})`) wherever the backend accepts values this
 * SDK's source docs don't exhaustively enumerate (e.g. future gateways),
 * so the SDK never rejects a value the server would accept.
 */

/** `GET /v1/payment/gateway?gateway=<name>` — currently-supported gateway names. Future gateways (paypal, mpesa, razorpay, ...) plug into the same `gateway` field once implemented server-side — see payment.ts's header comment. */
export type PaymentGatewayName = 'waafipay' | 'stripe' | (string & {});

/** `GET /v1/payment/gateway` response `environment` field, and the Admin "Save gateway" `environment` field. */
export type PaymentEnvironment = 'sandbox' | 'production';

/**
 * `payment_transactions.operation` — the operation that produced a
 * transaction row, confirmed against `PaymentTransaction.Operation`
 * (`backend/internal/modules/payment/model/models.go`) and every SDK
 * handler method in `sdk_handler.go`.
 */
export type PaymentOperation = 'purchase' | 'reversal' | 'refund' | 'preauthorize' | 'commit' | 'cancel' | 'hpp_purchase' | (string & {});

/**
 * `PaymentResult.status` / `PaymentTransaction.status` — the backend
 * returns whatever status string WaafiPay reports (docs/ai.md's own
 * example shows `"approved"` and `"declined"`); this is intentionally an
 * open string union rather than an exhaustive enum since WaafiPay's own
 * status vocabulary is not fully enumerated in docs/payment-gateways/waafipay.md.
 */
export type PaymentStatus = 'approved' | 'declined' | 'pending' | (string & {});

/** Alias matching the mission's requested `TransactionStatus` type name — identical vocabulary to `PaymentStatus`, since `PaymentTransaction.status` and `PaymentResult.status` are the same field on the wire. */
export type TransactionStatus = PaymentStatus;

/** `GET /v1/payment/gateway`'s response `status` concept — matches the Admin Dashboard's `GatewayStatus` field (`"active"` / `"inactive"`), reflected in the SDK's `Gateway.active` boolean. Kept for typing parity with the mission's requested `GatewayStatus` type name. */
export type GatewayStatus = 'active' | 'inactive';

// ── Stripe-specific enums ────────────────────────────────────────────────
//
// docs/payment-gateways/stripe.md, confirmed against
// `backend/internal/modules/stripe/dto/dto.go` and
// `backend/internal/modules/stripe/model/models.go`. Prefixed `Stripe*`
// since WaafiPay already claims the bare `PaymentStatus`/`GatewayStatus`
// names above with a different vocabulary.

/** `PaymentIntent.status` — docs/payment-gateways/stripe.md §7 "PaymentIntent Lifecycle" / §12 "Payment Status Mapping". Kept open since Stripe's own status vocabulary is not exhaustively guaranteed to be limited to this list. */
export type StripePaymentIntentStatus =
  | 'requires_payment_method'
  | 'requires_confirmation'
  | 'requires_action'
  | 'processing'
  | 'requires_capture'
  | 'succeeded'
  | 'canceled'
  | (string & {});

/** `CreatePaymentIntentRequest.capture_method` / `PaymentIntentResponse.capture_method`. */
export type StripeCaptureMethod = 'automatic' | 'manual';

/** `SetupIntent.status` — mirrors the PaymentIntent lifecycle minus the manual-capture branch (confirmed against `stripe_setup_intents.status` default `"requires_payment_method"`). */
export type StripeSetupIntentStatus =
  | 'requires_payment_method'
  | 'requires_confirmation'
  | 'requires_action'
  | 'processing'
  | 'succeeded'
  | 'canceled'
  | (string & {});

/** `CreateSetupIntentRequest.usage` / `SetupIntentResponse.usage`. */
export type StripeSetupIntentUsage = 'off_session' | 'on_session';

/** `CreateCheckoutSessionRequest.mode` / `CheckoutSessionResponse.mode`. */
export type StripeCheckoutMode = 'payment' | 'subscription' | 'setup';

/** `CheckoutSessionResponse.status` — confirmed against `stripe_checkout_sessions.status` default `"open"` and docs/payment-gateways/stripe.md §9 step 6 (`"complete"`). Stripe's own Checkout Session API additionally reports `"expired"`. */
export type StripeCheckoutSessionStatus = 'open' | 'complete' | 'expired' | (string & {});

/** `RefundRequest.reason` — docs/payment-gateways/stripe.md §14 "POST /v1/stripe/refund" request table. */
export type StripeRefundReason = 'duplicate' | 'fraudulent' | 'customer_request' | (string & {});

/** `RefundResponse.status` — confirmed against `stripe_refunds.status` default `"pending"` and §17 "Analytics Mapping" (`"succeeded"`, `"failed"`). Stripe's own Refund API additionally reports `"canceled"`. */
export type StripeRefundStatus = 'pending' | 'succeeded' | 'failed' | 'canceled' | (string & {});
