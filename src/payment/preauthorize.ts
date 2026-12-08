import { HttpClient } from '../client/index.js';
import { withPaymentErrors } from './errors.js';
import { normalizePaymentResult, PaymentResult, PaymentResultBody } from './responses.js';
import { PreauthorizeRequest } from './requests.js';
import { CallOptions } from './types.js';
import { validatePreauthorizeRequest } from './validators.js';
import { orderWire, paymentRequestOptions } from './options.js';

/**
 * `POST /v1/payment/preauthorize` — reserve funds on a customer's wallet
 * without capturing them, to be captured later via `commit()` or released
 * via `cancel()` (docs/payment-gateways/waafipay.md "Preauthorize").
 * Confirmed against `sdk_handler.go`'s `Preauthorize` handler.
 */
export async function preauthorize(client: HttpClient, request: PreauthorizeRequest, options?: CallOptions): Promise<PaymentResult> {
  validatePreauthorizeRequest(request);
  return withPaymentErrors('authorization', async () => {
    const response = await client.post<PaymentResultBody>(
      '/payment/preauthorize',
      {
        account_no: request.accountNo,
        amount: request.amount,
        order: orderWire(request.order),
        currency: request.currency,
        reference_id: request.referenceId,
        description: request.description,
      },
      paymentRequestOptions(options)
    );
    return normalizePaymentResult(response.data);
  });
}
