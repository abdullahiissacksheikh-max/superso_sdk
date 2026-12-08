import { HttpClient } from '../client/index.js';
import { encodeSegment } from '../utils/url.js';
import { withPaymentErrors } from './errors.js';
import { IPaymentTransactionsModule } from './interfaces.js';
import { normalizeTransaction, Transaction, TransactionBody } from './responses.js';
import { CallOptions } from './types.js';
import { requireNonEmptyId } from './validators.js';

/**
 * PaymentTransactionsModule — `payment.transactions` (docs/payment-gateways/waafipay.md
 * "Transactions").
 *
 * `get(transactionId)` wraps `GET /v1/payment/transaction/:id`, confirmed
 * against `sdk_handler.go`'s `GetTransaction` handler.
 *
 * `list()` is intentionally NOT implemented here. Confirmed against
 * `backend/internal/modules/payment/sdk/routes/sdk_payment_routes.go` (the
 * complete `X-API-Key` route table): there is no list/query route
 * registered for transactions under the SDK's authentication model.
 * Transaction listing exists only via
 * `GET /api/v1/projects/:projectId/payment/transactions` in
 * `backend/internal/modules/payment/routes/payment_routes.go`, which is
 * Admin-JWT only. `payment.transactions.get()` (single-record lookup by
 * ID) remains fully supported, matching the mission's own top-level
 * `await payment.transaction()` example.
 */
export class PaymentTransactionsModule implements IPaymentTransactionsModule {
  constructor(private readonly client: HttpClient) {}

  async get(transactionId: string, options?: CallOptions): Promise<Transaction> {
    requireNonEmptyId(transactionId, 'transactionId');
    return withPaymentErrors('lookup', async () => {
      const response = await this.client.get<TransactionBody>(`/payment/transaction/${encodeSegment(transactionId)}`, {
        signal: options?.signal,
      });
      return normalizeTransaction(response.data);
    });
  }
}
