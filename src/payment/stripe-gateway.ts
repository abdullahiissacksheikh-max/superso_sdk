import { GatewayModule } from './gateway.js';
import { IStripeGatewayModule } from './interfaces.js';
import { CallOptions, StripeGateway } from './types.js';

/**
 * StripeGatewayModule — `payment.stripe.gateway` (docs/payment-gateways/stripe.md
 * §5.2 "Initialization", §15 "GET /v1/payment/gateway?gateway=stripe").
 *
 * This does NOT duplicate any HTTP logic. `GET /v1/payment/gateway` is a
 * single, gateway-agnostic endpoint already implemented once in gateway.ts
 * (`GatewayModule`, built for WaafiPay and reused as-is here) — it already
 * returns `publishable_key` when `?gateway=stripe` is requested, confirmed
 * against the payment module's `serveStripeGateway` handler. This class
 * only fixes the `gateway` query parameter to `'stripe'` so callers can
 * write the more ergonomic `payment.stripe.gateway.get()` instead of
 * `payment.gateway.get({ gateway: 'stripe' })` — both resolve to the exact
 * same request.
 */
export class StripeGatewayModule implements IStripeGatewayModule {
  constructor(private readonly gatewayModule: GatewayModule) {}

  async get(options?: CallOptions): Promise<StripeGateway> {
    return this.gatewayModule.get({ gateway: 'stripe' }, options);
  }
}
