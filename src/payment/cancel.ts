import { HttpClient } from '../client/index.js';
import { withPaymentErrors } from './errors.js';
import { normalizePaymentResult, PaymentResult, PaymentResultBody } from './responses.js';
import { CancelRequest } from './requests.js';
import { CallOptions } from './types.js';
import { validateCancelRequest } from './validators.js';

/**
 * `POST /v1/payment/cancel` — release a hold previously reserved by
 * `preauthorize()` without capturing it (docs/payment-gateways/waafipay.md
 * "Cancel"). Confirmed against `sdk_handler.go`'s `CancelHold` handler.
 */
export async function cancel(client: HttpClient, request: CancelRequest, options?: CallOptions): Promise<PaymentResult> {
  validateCancelRequest(request);
  return withPaymentErrors('authorization', async () => {
    const response = await client.post<PaymentResultBody>(
      '/v1/payment/cancel',
      {
        transaction_id: request.transactionId,
        description: request.description,
      },
      { signal: options?.signal }
    );
    return normalizePaymentResult(response.data);
  });
}
