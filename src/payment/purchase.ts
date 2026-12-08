import { HttpClient } from '../client/index.js';
import { withPaymentErrors } from './errors.js';
import { normalizePaymentResult, PaymentResult, PaymentResultBody } from './responses.js';
import { PurchaseRequest } from './requests.js';
import { CallOptions } from './types.js';
import { validatePurchaseRequest } from './validators.js';
import { orderWire, paymentRequestOptions } from './options.js';

/**
 * `POST /v1/payment/purchase` — direct WaafiPay mobile-money charge
 * (docs/payment-gateways/waafipay.md "Purchase"). Confirmed against
 * `sdk_handler.go`'s `Purchase` handler and `dto.SDKPurchaseRequest`.
 */
export async function purchase(client: HttpClient, request: PurchaseRequest, options?: CallOptions): Promise<PaymentResult> {
  validatePurchaseRequest(request);
  return withPaymentErrors('purchase', async () => {
    const response = await client.post<PaymentResultBody>(
      '/payment/purchase',
      {
        account_no: request.accountNo,
        amount: request.amount,
        order: orderWire(request.order),
        currency: request.currency,
        invoice_id: request.invoiceId,
        reference_id: request.referenceId,
        description: request.description,
      },
      paymentRequestOptions(options)
    );
    return normalizePaymentResult(response.data);
  });
}
