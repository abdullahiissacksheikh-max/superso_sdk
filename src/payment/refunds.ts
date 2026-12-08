import { HttpClient } from '../client/index.js';
import { withStripeErrors } from './errors.js';
import { IStripeRefundsModule } from './interfaces.js';
import { CreateRefundRequest } from './requests.js';
import { normalizeRefund, RefundBody } from './responses.js';
import { CallOptions, Refund } from './types.js';
import { validateCreateRefundRequest } from './validators.js';
import { paymentRequestOptions } from './options.js';

/**
 * RefundsModule — `payment.stripe.refunds` (docs/payment-gateways/stripe.md
 * §10 "Refund Flow", §14/§15 "Complete API Reference"). Confirmed against
 * `backend/internal/modules/stripe/sdk/routes/sdk_routes.go`.
 *
 * Supports both full and partial refunds — omit `amountMinor` for a full
 * refund. Since 0.5.4 every call carries an `Idempotency-Key` header
 * (`options.idempotencyKey`, or a new random key per call): pass the same
 * key to retry one refund safely; two different partial refunds of one
 * order are never confused. Requires a trusted server key
 * (`payments:server` scope) — never call it from a browser or mobile app.
 *
 * `list()` is intentionally NOT implemented here — refund listing exists
 * only via `GET /api/v1/projects/:projectId/stripe/refunds`, Admin-JWT
 * only.
 */
export class RefundsModule implements IStripeRefundsModule {
  constructor(private readonly client: HttpClient) {}

  /** `POST /v1/stripe/refund` — issues a full or partial refund against a PaymentIntent. */
  async create(request: CreateRefundRequest, options?: CallOptions): Promise<Refund> {
    validateCreateRefundRequest(request);
    return withStripeErrors('refund', async () => {
      const response = await this.client.post<RefundBody>(
        '/stripe/refund',
        {
          stripe_payment_intent_id: request.stripePaymentIntentId,
          order_id: request.orderId,
          amount_minor: request.amountMinor,
          reason: request.reason,
        },
        paymentRequestOptions(options, true)
      );
      return normalizeRefund(response.data);
    });
  }
}
