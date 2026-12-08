import { ValidationError } from '../errors/index.js';
import {
  CancelRequest,
  CapturePaymentIntentRequest,
  CommitRequest,
  CreateCheckoutSessionRequest,
  CreateCustomerRequest,
  CreateRefundRequest,
  CreateSetupIntentRequest,
  HPPPurchaseRequest,
  HPPRefundRequest,
  OrderReference,
  PaymentIntentRequest,
  PreauthorizeRequest,
  PurchaseRequest,
  ReversalRequest,
  StatusLookupParams,
} from './requests.js';

/**
 * Client-side validation mirroring the backend's own request checks
 * (`paymenterrors.ErrMissingPhone`/`ErrMissingAmount`/`ErrInvalidAmount`/
 * `ErrMissingReference`/`ErrMissingTransaction` in
 * `backend/internal/modules/payment/errors/errors.go`) so malformed
 * requests fail fast, before a network round-trip. The backend remains
 * the final authority and re-validates independently.
 */

function requireNonEmptyString(value: unknown, field: string): void {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ValidationError(`"${field}" is required and must be a non-empty string.`);
  }
}

/** Exported for use by modules validating a bare ID parameter (e.g. `transactions.get(id)`, `status()`). */
export function requireNonEmptyId(value: unknown, field: string): void {
  requireNonEmptyString(value, field);
}

/** An order reference replaces the client amount (0.5.4). */
function requireAmountOrOrder(amount: unknown, order: OrderReference | undefined, field = 'amount'): void {
  if (order !== undefined) {
    if (!order || typeof order !== 'object') throw new ValidationError('"order" must be { collection, docId }.');
    requireNonEmptyString(order.collection, 'order.collection');
    requireNonEmptyString(order.docId, 'order.docId');
    if (amount !== undefined) requirePositiveAmount(amount, field);
    return;
  }
  requirePositiveAmount(amount, field);
}

function requirePositiveAmount(amount: unknown, field = 'amount'): void {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
    throw new ValidationError(`"${field}" is required and must be a number greater than zero.`);
  }
}

/**
 * `currency` is optional on every request — the backend is the single
 * source of truth and resolves a currency automatically when omitted (see
 * `paymentmodel.PaymentGateway.ResolveCurrency` / `stripemodel.StripeGateway.ResolveCurrency`
 * server-side). This only validates that, *if supplied*, it's a non-empty
 * string — never requires it.
 */
function optionalNonEmptyString(value: unknown, field: string): void {
  if (value !== undefined && (typeof value !== 'string' || value.trim().length === 0)) {
    throw new ValidationError(`"${field}", if provided, must be a non-empty string.`);
  }
}

export function validatePurchaseRequest(request: PurchaseRequest): void {
  requireNonEmptyString(request.accountNo, 'accountNo');
  requireAmountOrOrder(request.amount, request.order);
  optionalNonEmptyString(request.currency, 'currency');
  // The backend requires a reference; invoice_id is accepted in its place.
  if (!nonEmpty((request as { referenceId?: string }).referenceId) && !nonEmpty((request as { invoiceId?: string }).invoiceId)) {
    throw new ValidationError('"referenceId" (or "invoiceId") is required: the server uses it to identify the payment.');
  }
}

export function validateReversalRequest(request: ReversalRequest): void {
  requireNonEmptyString(request.transactionId, 'transactionId');
}

export function validatePreauthorizeRequest(request: PreauthorizeRequest): void {
  requireNonEmptyString(request.accountNo, 'accountNo');
  requireAmountOrOrder(request.amount, request.order);
  optionalNonEmptyString(request.currency, 'currency');
  if (!nonEmpty((request as { referenceId?: string }).referenceId)) {
    throw new ValidationError('"referenceId" is required: the server uses it to identify the payment.');
  }
}

export function validateCommitRequest(request: CommitRequest): void {
  requireNonEmptyString(request.transactionId, 'transactionId');
}

export function validateCancelRequest(request: CancelRequest): void {
  requireNonEmptyString(request.transactionId, 'transactionId');
}

export function validateHPPPurchaseRequest(request: HPPPurchaseRequest): void {
  requireNonEmptyString(request.accountNo, 'accountNo');
  requireAmountOrOrder(request.amount, request.order);
  optionalNonEmptyString(request.currency, 'currency');
  // The backend requires a reference; invoice_id is accepted in its place.
  if (!nonEmpty((request as { referenceId?: string }).referenceId) && !nonEmpty((request as { invoiceId?: string }).invoiceId)) {
    throw new ValidationError('"referenceId" (or "invoiceId") is required: the server uses it to identify the payment.');
  }
}

export function validateHPPRefundRequest(request: HPPRefundRequest): void {
  if (!request.transactionId && !request.referenceId) {
    throw new ValidationError('`hpp.refund()` requires at least one of "transactionId" or "referenceId".');
  }
}

export function validateStatusLookupParams(params: StatusLookupParams): void {
  if (!params.referenceId && !params.transactionId) {
    throw new ValidationError('`status()` requires at least one of "referenceId" or "transactionId".');
  }
}

// ── Stripe validators ────────────────────────────────────────────────────
//
// Mirrors the backend's own checks in
// `backend/internal/modules/stripe/errors/errors.go`
// (`ErrInvalidAmountMinor`/`ErrMissingOrderID`/`ErrMissingSuccessURL`/
// `ErrMissingCancelURL`/`ErrMissingLineItems`), so malformed requests fail
// fast, before a network round-trip. `currency` is intentionally NOT
// required here — the backend resolves it automatically (SDK-supplied ->
// merchant gateway config -> "usd" default) when omitted.

export function validatePaymentIntentRequest(request: PaymentIntentRequest): void {
  requireAmountOrOrder(request.amountMinor, request.order, 'amountMinor');
  optionalNonEmptyString(request.currency, 'currency');
  requireNonEmptyString(request.orderId, 'orderId');
}

export function validateCapturePaymentIntentRequest(piId: unknown, request?: CapturePaymentIntentRequest): void {
  requireNonEmptyString(piId, 'piId');
  if (request?.amountToCapture !== undefined) {
    requirePositiveAmount(request.amountToCapture, 'amountToCapture');
  }
}

export function validateCreateCustomerRequest(request: CreateCustomerRequest): void {
  // Every field is optional per `dto.CreateCustomerRequest` — the backend
  // accepts an empty customer and lets Stripe assign defaults. Nothing to
  // enforce client-side beyond the request object itself existing.
  void request;
}

export function validateCreateSetupIntentRequest(request: CreateSetupIntentRequest): void {
  // Every field is optional per `dto.CreateSetupIntentRequest`.
  void request;
}

export function validateCreateCheckoutSessionRequest(request: CreateCheckoutSessionRequest): void {
  requireNonEmptyString(request.mode, 'mode');
  if (!Array.isArray(request.lineItems) || request.lineItems.length === 0) {
    throw new ValidationError('`checkout.create()` requires at least one line item in "lineItems".');
  }
  for (const item of request.lineItems) {
    requireNonEmptyString(item.priceId, 'lineItems[].priceId');
  }
  requireNonEmptyString(request.successUrl, 'successUrl');
  requireNonEmptyString(request.cancelUrl, 'cancelUrl');
}

export function validateCreateRefundRequest(request: CreateRefundRequest): void {
  requireNonEmptyString(request.stripePaymentIntentId, 'stripePaymentIntentId');
  requireNonEmptyString(request.orderId, 'orderId');
  if (request.amountMinor !== undefined) {
    requirePositiveAmount(request.amountMinor, 'amountMinor');
  }
}

function nonEmpty(v: unknown): boolean {
  return typeof v === 'string' && v.trim() !== '';
}
