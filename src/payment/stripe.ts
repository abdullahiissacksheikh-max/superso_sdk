import { HttpClient } from '../client/index.js';
import { CheckoutModule } from './checkout.js';
import { CustomersModule } from './customers.js';
import { GatewayModule } from './gateway.js';
import { IStripeModule } from './interfaces.js';
import { PaymentIntentsModule } from './payment-intents.js';
import { PollingModule } from './polling.js';
import { RefundsModule } from './refunds.js';
import { SetupIntentsModule } from './setup-intents.js';
import { StripeGatewayModule } from './stripe-gateway.js';

/**
 * StripeModule — composition root for the Stripe gateway surface
 * (docs/payment-gateways/stripe.md), reachable at `payment.stripe`.
 * Coexists alongside WaafiPay under the same `PaymentModule` — see
 * payment.ts — without changing any WaafiPay method, type, or behavior.
 *
 *   await payment.stripe.gateway.get()
 *   await payment.stripe.paymentIntents.create({ amountMinor, currency, orderId })
 *   await payment.stripe.paymentIntents.get(piId)
 *   await payment.stripe.paymentIntents.capture(piId, { amountToCapture })
 *   await payment.stripe.paymentIntents.cancel(piId)
 *   await payment.stripe.customers.create({ email, name })
 *   await payment.stripe.customers.get(customerId)
 *   await payment.stripe.setupIntents.create({ stripeCustomerId, usage })
 *   await payment.stripe.checkout.create({ mode, lineItems, successUrl, cancelUrl })
 *   await payment.stripe.refunds.create({ stripePaymentIntentId, orderId })
 *   await payment.stripe.polling.wait(piId)
 *   await payment.stripe.polling.status(piId)
 *   const cancelWatch = payment.stripe.polling.watch(piId, (pi) => { ... })
 *
 * Authentication is always automatic — every call is routed through the
 * shared `HttpClient`, which attaches `x-api-key` from `SupersoConfig`.
 * Application code never touches headers, `Authorization`, `Bearer`, or a
 * raw `/v1/stripe/...` URL. Flutter/mobile apps never call Stripe
 * directly either — every Stripe API call originates from the Go backend
 * using a Restricted API Key; this SDK only ever receives a
 * `clientSecret` or `url` to complete the payment client-side (docs §1
 * "Key Design Principles").
 *
 * SCOPE — per docs/payment-gateways/stripe.md cross-checked against
 * `backend/internal/modules/stripe/sdk/routes/sdk_routes.go` (the
 * complete `X-API-Key` route table — 9 routes), this SDK implements every
 * one of them: gateway discovery (via the shared `payment.gateway`,
 * scoped here through `stripe-gateway.ts`), PaymentIntent create/get/
 * capture/cancel, Customer create/get, SetupIntent create, Checkout
 * Session create, and Refund create. `polling` is a pure client-side
 * convenience built entirely on `paymentIntents.get()` — this backend
 * uses polling, not webhooks, as its confirmation mechanism (docs §11).
 *
 * The following mission-requested operations are NOT exposed, because no
 * `X-API-Key`-authenticated route exists for them anywhere in the backend
 * — each has its own file explaining exactly why, following the same
 * "omit Admin-only, document clearly" pattern already used for WaafiPay,
 * Storage, Media, and AI:
 *  - `customers.list()` — Admin-JWT only (customers.ts).
 *  - `checkout.get()` — Admin-JWT only; the doc's own §9 step 6 implies an
 *    SDK-pollable status endpoint, but no such SDK route is registered —
 *    a documentation/backend mismatch (checkout.ts).
 *  - `analytics()`/`logs()` — no endpoint exists anywhere in the backend,
 *    SDK or Admin, for either (analytics.ts, logs.ts).
 */
export class StripeModule implements IStripeModule {
  readonly gateway: StripeGatewayModule;
  readonly paymentIntents: PaymentIntentsModule;
  readonly customers: CustomersModule;
  readonly setupIntents: SetupIntentsModule;
  readonly checkout: CheckoutModule;
  readonly refunds: RefundsModule;
  readonly polling: PollingModule;

  constructor(client: HttpClient, sharedGateway: GatewayModule) {
    this.gateway = new StripeGatewayModule(sharedGateway);
    this.paymentIntents = new PaymentIntentsModule(client);
    this.customers = new CustomersModule(client);
    this.setupIntents = new SetupIntentsModule(client);
    this.checkout = new CheckoutModule(client);
    this.refunds = new RefundsModule(client);
    this.polling = new PollingModule(this.paymentIntents);
  }
}
