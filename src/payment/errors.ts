import { isAuthorizationPolicyError, SupersoError, SupersoErrorOptions } from '../errors/index.js';

/**
 * Payment-domain error hierarchy (docs/payment-gateways/waafipay.md
 * "Error Codes", confirmed against
 * `backend/internal/modules/payment/errors/errors.go` and
 * `handler/sdk_handler.go`'s `mapSDKErr`). `GatewayError`/`TimeoutError`
 * are prefixed `PaymentGatewayError`/`PaymentTimeoutError` since the bare
 * names are already exported by the AI and Realtime modules respectively,
 * and would collide at the package root's `export *` barrel. `ValidationError`
 * and `AuthenticationError` are reused as-is from the shared hierarchy
 * (`src/errors/SupersoError.ts`) rather than redefined — they already fit
 * exactly (400 and 401, confirmed by `mapSDKErr`).
 */

/**
 * Backend error codes of the payment routes (0.5.4, backend ARCH-07), read
 * through `error.backendCode`. HTTP status in brackets.
 *
 * - `TRUSTED_KEY_REQUIRED` [403] refund, reversal, commit, cancel and Stripe
 *   capture/cancel/refund need a server key with the `payments:server` scope
 *   (`error.requiredPermission`).
 * - `INVALID_TRANSACTION_STATE` [409] the original is not approved, or the
 *   hold was already committed/cancelled.
 * - `REFUND_EXCEEDS_ORIGINAL` [422] refunds would exceed the original amount.
 * - `CURRENCY_MISMATCH` [422] currency differs from the original.
 * - `IDEMPOTENCY_KEY_REUSED` [409] the reference or key was already used for
 *   a different request (another user, amount, currency or phone).
 * - `IN_PROGRESS` [409] an identical request is still being processed or its
 *   outcome is not yet known; retry later with the same reference/key.
 * - `PAYMENT_NOT_RECORDED` [503] the server could not record the attempt;
 *   the provider was not called.
 * - `CALLBACK_HOST_NOT_ALLOWED` [422] HPP callback URL is not https or not
 *   in the gateway's allowed hosts.
 * - `RATE_LIMITED` [429] too many payment prompts.
 * - `ORDER_NOT_PAYABLE` [422] the `order` document is missing, paid, owned by
 *   another user, or its collection is not write-protected.
 */
export const PaymentErrorCodes = {
  TRUSTED_KEY_REQUIRED: 'TRUSTED_KEY_REQUIRED',
  INVALID_TRANSACTION_STATE: 'INVALID_TRANSACTION_STATE',
  REFUND_EXCEEDS_ORIGINAL: 'REFUND_EXCEEDS_ORIGINAL',
  CURRENCY_MISMATCH: 'CURRENCY_MISMATCH',
  IDEMPOTENCY_KEY_REUSED: 'IDEMPOTENCY_KEY_REUSED',
  IN_PROGRESS: 'IN_PROGRESS',
  PAYMENT_NOT_RECORDED: 'PAYMENT_NOT_RECORDED',
  CALLBACK_HOST_NOT_ALLOWED: 'CALLBACK_HOST_NOT_ALLOWED',
  RATE_LIMITED: 'RATE_LIMITED',
  ORDER_NOT_PAYABLE: 'ORDER_NOT_PAYABLE',
} as const;

/** Base class for every error specific to the Payment module. */
export class PaymentError extends SupersoError {
  constructor(options: SupersoErrorOptions) {
    super(options);
    this.name = 'PaymentError';
  }
}

/** Gateway configuration/availability failures: not configured (404, `ErrGatewayNotFound`), not active, or missing API/HPP credentials (503, `ErrGatewayNotActive`/`ErrCredentialsNotSet`/`ErrHPPCredentialsNotSet`). Also thrown client-side by `gateway.get()` for an unsupported `?gateway=` value (400). */
export class PaymentGatewayError extends PaymentError {
  constructor(message: string, status?: number, details?: unknown) {
    super({ message, status, code: 'PAYMENT_GATEWAY_ERROR', details });
    this.name = 'PaymentGatewayError';
  }
}

/** `purchase()` was declined, timed out, or cancelled by the customer (HTTP 402 — `ErrWaafiDeclined`/`ErrWaafiTimeout`/`ErrWaafiCancelled`). Carries the partial `PaymentResult` the gateway returned, if any, in `details`. */
export class PurchaseError extends PaymentError {
  constructor(message: string, details?: unknown, status = 402) {
    super({ message, status, code: 'PURCHASE_ERROR', details });
    this.name = 'PurchaseError';
  }
}

/** `reversal()`/`hpp.refund()` failures not covered by a more specific subclass — e.g. the referenced transaction was not found (404, `ErrTransactionNotFound`). */
export class ReversalError extends PaymentError {
  constructor(message: string, status?: number, details?: unknown) {
    super({ message, status, code: 'REVERSAL_ERROR', details });
    this.name = 'ReversalError';
  }
}

/** `preauthorize()`/`commit()`/`cancel()` failures — hold authorization was declined, the referenced hold was not found, or it could not be committed/cancelled. */
export class AuthorizationError extends PaymentError {
  constructor(message: string, status?: number, details?: unknown) {
    super({ message, status, code: 'AUTHORIZATION_ERROR', details });
    this.name = 'AuthorizationError';
  }
}

/**
 * Gateway health-check failures. Defined for API completeness (per the
 * mission's requested error catalog) even though no `X-API-Key` health
 * endpoint exists today — see health.ts's header comment. Not currently
 * thrown by anything in this SDK.
 */
export class HealthError extends PaymentError {
  constructor(message: string, details?: unknown) {
    super({ message, code: 'HEALTH_ERROR', details });
    this.name = 'HealthError';
  }
}

/**
 * Webhook signature/delivery failures. Defined for API completeness (per
 * the mission's requested error catalog) even though no webhook route
 * exists anywhere in the backend today — see webhooks.ts's header
 * comment. Not currently thrown by anything in this SDK.
 */
export class WebhookError extends PaymentError {
  constructor(message: string, details?: unknown) {
    super({ message, code: 'WEBHOOK_ERROR', details });
    this.name = 'WebhookError';
  }
}

/** The upstream WaafiPay gateway itself failed or was unreachable (HTTP 502 — `ErrWaafiAPIError`) or timed out at the network layer. */
export class PaymentTimeoutError extends PaymentError {
  constructor(message = 'The payment gateway did not respond in time.', details?: unknown) {
    super({ message, status: 502, code: 'PAYMENT_TIMEOUT', details });
    this.name = 'PaymentTimeoutError';
  }
}

/**
 * Wraps a call that goes through the shared `HttpClient`, re-throwing the
 * resulting `SupersoError` as the more specific Payment subclass based on
 * the real HTTP status `backend/internal/modules/payment/handler/sdk_handler.go`'s
 * `mapSDKErr` returns (there is no machine-readable error `code` field on
 * this backend's error envelope — every error uses the generic `"ERROR"`
 * code — so status + the calling operation is the only reliable signal).
 * `operation` selects which subclass a 402/404/503 becomes, since those
 * statuses are shared across purchase/reversal/authorization flows.
 */
export async function withPaymentErrors<T>(operation: 'purchase' | 'reversal' | 'authorization' | 'gateway' | 'lookup', fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    // 0.6.0: authorization errors (incl. 503 POLICY_UNAVAILABLE) pass through.
    if (isAuthorizationPolicyError(err)) throw err;
    if (err instanceof SupersoError) {
      const { message, status, details } = err;
      if (status === 402) {
        throw new PurchaseError(message, details);
      }
      if (status === 502) {
        throw new PaymentTimeoutError(message, details);
      }
      if (status === 404 || status === 503) {
        // 0.5.4: keep the real status (404 / 503 PAYMENT_NOT_RECORDED).
        if (operation === 'purchase') throw new PurchaseError(message, details, status);
        if (operation === 'reversal') throw new ReversalError(message, status, details);
        if (operation === 'authorization') throw new AuthorizationError(message, status, details);
        throw new PaymentGatewayError(message, status, details);
      }
    }
    throw err;
  }
}

// ── Stripe error hierarchy ───────────────────────────────────────────────
//
// docs/payment-gateways/stripe.md "Error Codes"/§14, confirmed against
// `backend/internal/modules/stripe/errors/errors.go` and
// `handler/sdk_handler.go`'s `mapSDKErr`. `GatewayError` is prefixed
// `StripeGatewayError` since the bare name is already exported by the AI
// module (`ai/errors.ts`) and would collide at the package root's
// `export *` barrel — the exact same reason WaafiPay's own gateway error
// above is named `PaymentGatewayError`. `ValidationError` is reused as-is
// from the shared hierarchy (400, confirmed by `mapSDKErr`'s
// `ErrInvalidAmountMinor`/`ErrMissingCurrency`/`ErrMissingOrderID`/
// `ErrMissingSuccessURL`/`ErrMissingCancelURL`/`ErrMissingLineItems`
// branch) rather than redefined.

/** Base class for every error specific to the Stripe gateway. */
export class StripeError extends PaymentError {
  constructor(options: SupersoErrorOptions) {
    super(options);
    this.name = 'StripeError';
  }
}

/** Stripe gateway configuration/availability failures: not configured (404, `ErrGatewayNotFound`) or not active / credentials not set (503, `ErrGatewayNotActive`/`ErrCredentialsNotSet`/`ErrWebhookSecretNotSet`). */
export class StripeGatewayError extends StripeError {
  constructor(message: string, status?: number, details?: unknown) {
    super({ message, status, code: 'STRIPE_GATEWAY_ERROR', details });
    this.name = 'StripeGatewayError';
  }
}

/** `paymentIntents.create()` failed — card declined (402, `ErrStripeCardDeclined`), invalid request (400), or the Stripe API itself errored/timed out (502, `ErrStripeAPIError`). Also thrown for `paymentIntents.get()` on a PaymentIntent that doesn't exist (404, `ErrPaymentIntentNotFound`). */
export class PaymentIntentError extends StripeError {
  constructor(message: string, status?: number, details?: unknown) {
    super({ message, status, code: 'PAYMENT_INTENT_ERROR', details });
    this.name = 'PaymentIntentError';
  }
}

/** `paymentIntents.capture()` failed — e.g. the PaymentIntent was not in a capturable state, or the referenced PaymentIntent was not found. */
export class CaptureError extends StripeError {
  constructor(message: string, status?: number, details?: unknown) {
    super({ message, status, code: 'CAPTURE_ERROR', details });
    this.name = 'CaptureError';
  }
}

/** `customers.create()`/`customers.get()` failed — e.g. the referenced Stripe customer was not found (404, `ErrCustomerNotFound`). */
export class CustomerError extends StripeError {
  constructor(message: string, status?: number, details?: unknown) {
    super({ message, status, code: 'CUSTOMER_ERROR', details });
    this.name = 'CustomerError';
  }
}

/** `setupIntents.create()` failed — e.g. the referenced Stripe customer was not found, or the underlying Stripe API call failed. */
export class SetupIntentError extends StripeError {
  constructor(message: string, status?: number, details?: unknown) {
    super({ message, status, code: 'SETUP_INTENT_ERROR', details });
    this.name = 'SetupIntentError';
  }
}

/** `checkout.create()` failed — e.g. missing `successUrl`/`cancelUrl`/line items (400), or the underlying Stripe API call failed. */
export class CheckoutError extends StripeError {
  constructor(message: string, status?: number, details?: unknown) {
    super({ message, status, code: 'CHECKOUT_ERROR', details });
    this.name = 'CheckoutError';
  }
}

/** `refunds.create()` failed — e.g. the referenced PaymentIntent was not found, or it was already fully refunded. */
export class RefundError extends StripeError {
  constructor(message: string, status?: number, details?: unknown) {
    super({ message, status, code: 'REFUND_ERROR', details });
    this.name = 'RefundError';
  }
}

/** `polling.wait()`/`polling.watch()` gave up — the configured `maxAttempts` was reached without the PaymentIntent settling into `succeeded`/`canceled`, or the caller's `AbortSignal` fired. Purely client-side; never thrown by the backend itself. */
export class PollingError extends StripeError {
  constructor(message: string, details?: unknown) {
    super({ message, code: 'POLLING_ERROR', details });
    this.name = 'PollingError';
  }
}

/**
 * Wraps a call that goes through the shared `HttpClient`, re-throwing the
 * resulting `SupersoError` as the more specific Stripe subclass based on
 * the real HTTP status `backend/internal/modules/stripe/handler/sdk_handler.go`'s
 * `mapSDKErr` returns (this backend's error envelope always uses the
 * generic `code: "ERROR"` — confirmed identical to WaafiPay's — so status
 * + the calling operation is the only reliable signal). `operation`
 * selects which subclass a shared status (404/503/402/502) becomes, since
 * those statuses are reused across every Stripe resource.
 */
export async function withStripeErrors<T>(
  operation: 'gateway' | 'paymentIntent' | 'capture' | 'customer' | 'setupIntent' | 'checkout' | 'refund',
  fn: () => Promise<T>
): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    // 0.6.0: authorization errors (incl. 503 POLICY_UNAVAILABLE) pass through.
    if (isAuthorizationPolicyError(err)) throw err;
    if (err instanceof SupersoError) {
      const { message, status, details } = err;
      if (status === 404 || status === 503) {
        switch (operation) {
          case 'gateway':
            throw new StripeGatewayError(message, status, details);
          case 'paymentIntent':
            throw new PaymentIntentError(message, status, details);
          case 'capture':
            throw new CaptureError(message, status, details);
          case 'customer':
            throw new CustomerError(message, status, details);
          case 'setupIntent':
            throw new SetupIntentError(message, status, details);
          case 'checkout':
            throw new CheckoutError(message, status, details);
          case 'refund':
            throw new RefundError(message, status, details);
        }
      }
      if (status === 402) {
        throw new PaymentIntentError(message, status, details);
      }
      if (status === 502) {
        throw new PaymentTimeoutError(message, details);
      }
    }
    throw err;
  }
}
