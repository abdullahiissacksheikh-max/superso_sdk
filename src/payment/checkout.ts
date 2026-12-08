import { HttpClient } from '../client/index.js';
import { withStripeErrors } from './errors.js';
import { IStripeCheckoutModule } from './interfaces.js';
import { CreateCheckoutSessionRequest } from './requests.js';
import { CheckoutSessionBody, normalizeCheckoutSession } from './responses.js';
import { CallOptions, CheckoutSession } from './types.js';
import { validateCreateCheckoutSessionRequest } from './validators.js';
import { paymentRequestOptions } from './options.js';

/**
 * CheckoutModule — `payment.stripe.checkout` (docs/payment-gateways/stripe.md
 * §9 "Checkout Session Flow", §14/§15 "Complete API Reference").
 *
 * `create()` wraps `POST /v1/stripe/checkout-sessions`, confirmed against
 * `backend/internal/modules/stripe/sdk/routes/sdk_routes.go`.
 *
 * `get()` is intentionally NOT implemented here — despite docs §9 step 6
 * ("Poll `GET /v1/stripe/checkout-sessions/:csId` to confirm status =
 * 'complete'") describing an SDK-pollable status endpoint, the real,
 * registered route table in `sdk_routes.go` (the complete `X-API-Key`
 * route list — 9 routes total) contains no such route. A Checkout Session
 * lookup route exists only as
 * `GET /api/v1/projects/:projectId/stripe/checkout-sessions/:csId` in
 * `backend/internal/modules/stripe/routes/admin_routes.go`, Admin-JWT
 * only. This is a documentation/backend mismatch — the backend route
 * table is treated as ground truth, so `checkout.get()` is not exposed to
 * avoid shipping a method that would 404 against every real deployment.
 * Callers who need to confirm a Checkout Session's terminal status today
 * must do so from the Admin Dashboard (or `success_url`/`cancel_url`
 * redirect handling on their own backend), not through this SDK.
 */
export class CheckoutModule implements IStripeCheckoutModule {
  constructor(private readonly client: HttpClient) {}

  /** `POST /v1/stripe/checkout-sessions` — creates a Stripe-hosted Checkout Session and returns its redirect `url`. */
  async create(request: CreateCheckoutSessionRequest, options?: CallOptions): Promise<CheckoutSession> {
    validateCreateCheckoutSessionRequest(request);
    return withStripeErrors('checkout', async () => {
      const response = await this.client.post<CheckoutSessionBody>(
        '/stripe/checkout-sessions',
        {
          mode: request.mode,
          line_items: request.lineItems.map((item) => ({
            price_id: item.priceId,
            quantity: item.quantity,
          })),
          success_url: request.successUrl,
          cancel_url: request.cancelUrl,
          customer_id: request.customerId,
          metadata: request.metadata,
        },
        paymentRequestOptions(options)
      );
      return normalizeCheckoutSession(response.data);
    });
  }
}
