import { HttpClient } from '../client/index.js';
import { encodeSegment } from '../utils/url.js';
import { withStripeErrors } from './errors.js';
import { IStripePaymentIntentsModule } from './interfaces.js';
import { CapturePaymentIntentRequest, PaymentIntentRequest } from './requests.js';
import { normalizePaymentIntent, PaymentIntentBody } from './responses.js';
import { CallOptions, PaymentIntent } from './types.js';
import { validateCapturePaymentIntentRequest, validatePaymentIntentRequest } from './validators.js';
import { orderWire, paymentRequestOptions } from './options.js';

/**
 * PaymentIntentsModule — `payment.stripe.paymentIntents`
 * (docs/payment-gateways/stripe.md §7 "PaymentIntent Lifecycle", §14/§15
 * "Complete API Reference"). Confirmed against
 * `backend/internal/modules/stripe/sdk/routes/sdk_routes.go` and
 * `handler/sdk_handler.go`.
 *
 * `get()` always reflects the *live* Stripe status: the backend calls the
 * Stripe API on every request and syncs its database before responding
 * (docs §11 "Payment Confirmation — Polling") — this SDK never caches or
 * guesses a status client-side.
 */
export class PaymentIntentsModule implements IStripePaymentIntentsModule {
  constructor(private readonly client: HttpClient) {}

  /** `POST /v1/stripe/payment-intents` — creates a PaymentIntent and returns the `clientSecret` needed by `Stripe.instance.initPaymentSheet()`. */
  async create(request: PaymentIntentRequest, options?: CallOptions): Promise<PaymentIntent> {
    validatePaymentIntentRequest(request);
    return withStripeErrors('paymentIntent', async () => {
      const response = await this.client.post<PaymentIntentBody>(
        '/stripe/payment-intents',
        {
          amount_minor: request.amountMinor,
          order: orderWire(request.order),
          currency: request.currency,
          order_id: request.orderId,
          customer_id: request.customerId,
          capture_method: request.captureMethod,
          description: request.description,
          metadata: request.metadata,
        },
        paymentRequestOptions(options)
      );
      return normalizePaymentIntent(response.data);
    });
  }

  /** `GET /v1/stripe/payment-intents/:piId` — retrieves the live status of a PaymentIntent by its Stripe ID. */
  async get(piId: string, options?: CallOptions): Promise<PaymentIntent> {
    validateCapturePaymentIntentRequest(piId);
    return withStripeErrors('paymentIntent', async () => {
      const response = await this.client.get<PaymentIntentBody>(`/stripe/payment-intents/${encodeSegment(piId)}`, {
        signal: options?.signal,
      });
      return normalizePaymentIntent(response.data);
    });
  }

  /** `POST /v1/stripe/payment-intents/:piId/capture` — captures funds on a PaymentIntent created with `captureMethod: 'manual'`. */
  async capture(piId: string, request?: CapturePaymentIntentRequest, options?: CallOptions): Promise<PaymentIntent> {
    validateCapturePaymentIntentRequest(piId, request);
    return withStripeErrors('capture', async () => {
      const response = await this.client.post<PaymentIntentBody>(
        `/stripe/payment-intents/${encodeSegment(piId)}/capture`,
        { amount_to_capture: request?.amountToCapture },
        paymentRequestOptions(options)
      );
      return normalizePaymentIntent(response.data);
    });
  }

  /** `POST /v1/stripe/payment-intents/:piId/cancel` — cancels an uncaptured PaymentIntent, releasing the authorization hold at no cost. */
  async cancel(piId: string, options?: CallOptions): Promise<PaymentIntent> {
    validateCapturePaymentIntentRequest(piId);
    return withStripeErrors('paymentIntent', async () => {
      const response = await this.client.post<PaymentIntentBody>(
        `/stripe/payment-intents/${encodeSegment(piId)}/cancel`,
        undefined,
        paymentRequestOptions(options)
      );
      return normalizePaymentIntent(response.data);
    });
  }
}
