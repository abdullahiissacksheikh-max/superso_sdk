import { HttpClient } from '../client/index.js';
import { encodeSegment } from '../utils/url.js';
import { withStripeErrors } from './errors.js';
import { IStripeCustomersModule } from './interfaces.js';
import { CreateCustomerRequest } from './requests.js';
import { CustomerBody, normalizeCustomer } from './responses.js';
import { CallOptions, Customer } from './types.js';
import { requireNonEmptyId, validateCreateCustomerRequest } from './validators.js';
import { paymentRequestOptions } from './options.js';

/**
 * CustomersModule — `payment.stripe.customers` (docs/payment-gateways/stripe.md
 * §5.6 "Saved Cards (SetupIntent + Customer)", §14/§15 "Complete API
 * Reference"). Confirmed against
 * `backend/internal/modules/stripe/sdk/routes/sdk_routes.go`.
 *
 * `list()` is intentionally NOT implemented here. Confirmed against the
 * complete `X-API-Key` route table: there is no list route for customers
 * under the SDK's authentication model. Customer listing exists only via
 * `GET /api/v1/projects/:projectId/stripe/customers` in
 * `backend/internal/modules/stripe/routes/admin_routes.go`, which is
 * Admin-JWT only. `customers.create()` and `customers.get()` (single-record
 * lookup by Stripe customer ID) remain fully supported.
 */
export class CustomersModule implements IStripeCustomersModule {
  constructor(private readonly client: HttpClient) {}

  /** `POST /v1/stripe/customers` — creates a Stripe Customer object for saved-card flows. */
  async create(request: CreateCustomerRequest, options?: CallOptions): Promise<Customer> {
    validateCreateCustomerRequest(request);
    return withStripeErrors('customer', async () => {
      const response = await this.client.post<CustomerBody>(
        '/stripe/customers',
        {
          email: request.email,
          name: request.name,
          internal_user_id: request.internalUserId,
          metadata: request.metadata,
        },
        paymentRequestOptions(options)
      );
      return normalizeCustomer(response.data);
    });
  }

  /** `GET /v1/stripe/customers/:customerId` — retrieves a Customer by Stripe customer ID (`cus_...`). */
  async get(customerId: string, options?: CallOptions): Promise<Customer> {
    requireNonEmptyId(customerId, 'customerId');
    return withStripeErrors('customer', async () => {
      const response = await this.client.get<CustomerBody>(`/stripe/customers/${encodeSegment(customerId)}`, {
        signal: options?.signal,
      });
      return normalizeCustomer(response.data);
    });
  }
}
