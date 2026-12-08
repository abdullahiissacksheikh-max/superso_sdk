import { HttpClient } from '../client/index.js';
import { withPaymentErrors } from './errors.js';
import { normalizePaymentResult, PaymentResult, PaymentResultBody } from './responses.js';
import { ReversalRequest } from './requests.js';
import { CallOptions } from './types.js';
import { validateReversalRequest } from './validators.js';
import { paymentRequestOptions } from './options.js';

/**
 * `POST /v1/payment/reversal` — reverse a completed purchase within
 * WaafiPay's 24-hour reversal window (docs/payment-gateways/waafipay.md
 * "Reversal"). Confirmed against `sdk_handler.go`'s `Reversal` handler.
 */
export async function reversal(client: HttpClient, request: ReversalRequest, options?: CallOptions): Promise<PaymentResult> {
  validateReversalRequest(request);
  return withPaymentErrors('reversal', async () => {
    const response = await client.post<PaymentResultBody>(
      '/payment/reversal',
      {
        transaction_id: request.transactionId,
        description: request.description,
      },
      paymentRequestOptions(options)
    );
    return normalizePaymentResult(response.data);
  });
}
