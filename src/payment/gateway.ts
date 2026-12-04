import { HttpClient } from '../client/index.js';
import { withPaymentErrors } from './errors.js';
import { IGatewayModule } from './interfaces.js';
import { GatewayQueryParams } from './requests.js';
import { Gateway } from './responses.js';
import { CallOptions } from './types.js';

/**
 * GatewayModule — `payment.gateway` (docs/payment-gateways/waafipay.md
 * "Gateway Discovery").
 *
 * `get()` wraps `GET /v1/payment/gateway`, letting callers pass a plain
 * `{ gateway: 'waafipay' }` object instead of building a query string by
 * hand — the SDK constructs `?gateway=waafipay` internally.
 *
 * `health()` is intentionally NOT implemented here. Confirmed directly
 * against `backend/internal/modules/payment/sdk/routes/sdk_payment_routes.go`
 * (the complete `X-API-Key` route table — 10 routes, none of them a health
 * check) and `backend/internal/modules/payment/routes/payment_routes.go`
 * (Admin-JWT only): the real health-check route is
 * `GET /api/v1/projects/:projectId/payment/gateway/health`, authenticated
 * with an Admin `Authorization: Bearer <JWT>`, not this SDK's `X-API-Key`.
 * (Note also that docs/payment-gateways/waafipay.md's "Health Checks"
 * section describes this as a `POST`; the real registered route is `GET`.)
 * There is no SDK-reachable equivalent, so no `payment.gateway.health()`
 * method is exposed — see health.ts for the full explanation and the
 * mission's requested `payment.health()` top-level alias.
 */
export class GatewayModule implements IGatewayModule {
  constructor(private readonly client: HttpClient) {}

  async get(params?: GatewayQueryParams, options?: CallOptions): Promise<Gateway> {
    return withPaymentErrors('gateway', async () => {
      const response = await this.client.get<Gateway>('/v1/payment/gateway', {
        query: { gateway: params?.gateway },
        signal: options?.signal,
      });
      return response.data;
    });
  }
}
