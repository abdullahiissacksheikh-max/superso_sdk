import { HttpClient } from '../client/index.js';
import { withStripeErrors } from './errors.js';
import { IStripeSetupIntentsModule } from './interfaces.js';
import { CreateSetupIntentRequest } from './requests.js';
import { normalizeSetupIntent, SetupIntentBody } from './responses.js';
import { CallOptions, SetupIntent } from './types.js';
import { validateCreateSetupIntentRequest } from './validators.js';
import { paymentRequestOptions } from './options.js';

/**
 * SetupIntentsModule — `payment.stripe.setupIntents`
 * (docs/payment-gateways/stripe.md §5.6 "Saved Cards (SetupIntent +
 * Customer)", §14/§15 "Complete API Reference"). Confirmed against
 * `backend/internal/modules/stripe/sdk/routes/sdk_routes.go`.
 *
 * Only `create()` is exposed — the mission's own requested method list for
 * this submodule is `create()` alone. `get()`/`list()` exist only as
 * Admin-JWT routes (`GET /api/v1/projects/:projectId/stripe/setup-intents`
 * and `.../setup-intents/:siId` in
 * `backend/internal/modules/stripe/routes/admin_routes.go`) — there is no
 * `X-API-Key` equivalent, so none is exposed here.
 */
export class SetupIntentsModule implements IStripeSetupIntentsModule {
  constructor(private readonly client: HttpClient) {}

  /** `POST /v1/stripe/setup-intents` — creates a SetupIntent for saving a card without charging. Returns `clientSecret` for `Stripe.instance.initPaymentSheet({ setupIntentClientSecret })`. */
  async create(request: CreateSetupIntentRequest, options?: CallOptions): Promise<SetupIntent> {
    validateCreateSetupIntentRequest(request);
    return withStripeErrors('setupIntent', async () => {
      const response = await this.client.post<SetupIntentBody>(
        '/stripe/setup-intents',
        {
          stripe_customer_id: request.stripeCustomerId,
          usage: request.usage,
        },
        paymentRequestOptions(options)
      );
      return normalizeSetupIntent(response.data);
    });
  }
}
