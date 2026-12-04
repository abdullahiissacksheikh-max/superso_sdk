import { HttpClient } from '../client/index.js';
import { withPaymentErrors } from './errors.js';
import { normalizePaymentResult, PaymentResult, PaymentResultBody } from './responses.js';
import { CommitRequest } from './requests.js';
import { CallOptions } from './types.js';
import { validateCommitRequest } from './validators.js';

/**
 * `POST /v1/payment/commit` — capture funds previously reserved by
 * `preauthorize()` (docs/payment-gateways/waafipay.md "Commit"). Confirmed
 * against `sdk_handler.go`'s `Commit` handler.
 */
export async function commit(client: HttpClient, request: CommitRequest, options?: CallOptions): Promise<PaymentResult> {
  validateCommitRequest(request);
  return withPaymentErrors('authorization', async () => {
    const response = await client.post<PaymentResultBody>(
      '/v1/payment/commit',
      {
        transaction_id: request.transactionId,
        description: request.description,
      },
      { signal: options?.signal }
    );
    return normalizePaymentResult(response.data);
  });
}
