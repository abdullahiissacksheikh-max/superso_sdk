import { HttpClient } from '../client/index.js';
import { withPaymentErrors } from './errors.js';
import { StatusLookupParams } from './requests.js';
import { normalizePaymentResult, PaymentResult, PaymentResultBody } from './responses.js';
import { CallOptions } from './types.js';
import { validateStatusLookupParams } from './validators.js';

/**
 * `GET /v1/payment/status` — live status lookup by `referenceId` or
 * `transactionId` (docs/payment-gateways/waafipay.md "Status Lookup").
 * Confirmed against `sdk_handler.go`'s `GetStatus` handler. The SDK builds
 * the query string internally — callers never construct
 * `?reference_id=...`/`?transaction_id=...` themselves.
 */
export async function status(client: HttpClient, params: StatusLookupParams, options?: CallOptions): Promise<PaymentResult> {
  validateStatusLookupParams(params);
  return withPaymentErrors('lookup', async () => {
    const response = await client.get<PaymentResultBody>('/v1/payment/status', {
      query: {
        reference_id: params.referenceId,
        transaction_id: params.transactionId,
      },
      signal: options?.signal,
    });
    return normalizePaymentResult(response.data);
  });
}
