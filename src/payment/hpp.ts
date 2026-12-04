import { HttpClient } from '../client/index.js';
import { withPaymentErrors } from './errors.js';
import { IHPPModule } from './interfaces.js';
import { HPPPurchaseRequest, HPPRefundRequest } from './requests.js';
import { HPPPurchase, HPPRefund, normalizePaymentResult, PaymentResultBody } from './responses.js';
import { CallOptions } from './types.js';
import { validateHPPPurchaseRequest, validateHPPRefundRequest } from './validators.js';

/**
 * HPPModule — `payment.hpp` (docs/payment-gateways/waafipay.md "Hosted
 * Payment Page (HPP)").
 *
 * `purchase()` wraps `POST /v1/payment/hpp/purchase`, returning a
 * `hppUrl` the caller redirects the customer to.
 *
 * `refund()` wraps `POST /v1/payment/refund` — confirmed directly against
 * the registered Fiber route in `sdk_payment_routes.go`; the real path is
 * `/v1/payment/refund`, NOT `/v1/payment/hpp/refund` as some documentation
 * examples imply. It is exposed here as `payment.hpp.refund()` per the
 * mission's requested namespace, since the backend's own route comment
 * describes it as the refund operation for HPP-originated transactions.
 */
export class HPPModule implements IHPPModule {
  constructor(private readonly client: HttpClient) {}

  async purchase(request: HPPPurchaseRequest, options?: CallOptions): Promise<HPPPurchase> {
    validateHPPPurchaseRequest(request);
    return withPaymentErrors('purchase', async () => {
      const response = await this.client.post<PaymentResultBody>(
        '/v1/payment/hpp/purchase',
        {
          account_no: request.accountNo,
          amount: request.amount,
          currency: request.currency,
          invoice_id: request.invoiceId,
          reference_id: request.referenceId,
          description: request.description,
          success_callback_url: request.successCallbackUrl,
          failure_callback_url: request.failureCallbackUrl,
        },
        { signal: options?.signal }
      );
      return normalizePaymentResult(response.data);
    });
  }

  async refund(request: HPPRefundRequest, options?: CallOptions): Promise<HPPRefund> {
    validateHPPRefundRequest(request);
    return withPaymentErrors('reversal', async () => {
      const response = await this.client.post<PaymentResultBody>(
        '/v1/payment/refund',
        {
          transaction_id: request.transactionId,
          reference_id: request.referenceId,
          amount: request.amount,
          description: request.description,
        },
        { signal: options?.signal }
      );
      return normalizePaymentResult(response.data);
    });
  }
}
