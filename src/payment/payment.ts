import { HttpClient } from '../client/index.js';
import { SdkModule } from '../interfaces/index.js';
import { cancel } from './cancel.js';
import { commit } from './commit.js';
import { GatewayModule } from './gateway.js';
import { HPPModule } from './hpp.js';
import { IPaymentModule } from './interfaces.js';
import { preauthorize } from './preauthorize.js';
import { purchase } from './purchase.js';
import {
  CancelRequest,
  CommitRequest,
  PreauthorizeRequest,
  PurchaseRequest,
  ReversalRequest,
  StatusLookupParams,
} from './requests.js';
import { reversal } from './reversal.js';
import { PaymentResult, Transaction } from './responses.js';
import { status } from './status.js';
import { StripeModule } from './stripe.js';
import { PaymentTransactionsModule } from './transactions.js';
import { CallOptions } from './types.js';

/**
 * PaymentModule — composition root for the Superso Payment SDK
 * (docs/payment-gateways/waafipay.md), scoped to the WaafiPay gateway.
 *
 *   await payment.gateway.get()
 *   await payment.gateway.get({ gateway: 'waafipay' })
 *   await payment.purchase({ accountNo, amount, currency })
 *   await payment.reversal({ transactionId })
 *   await payment.preauthorize({ accountNo, amount, currency })
 *   await payment.commit({ transactionId })
 *   await payment.cancel({ transactionId })
 *   await payment.status({ referenceId })
 *   await payment.transaction(transactionId)
 *   await payment.transactions.get(transactionId)
 *   await payment.hpp.purchase({ accountNo, amount, currency })
 *   await payment.hpp.refund({ transactionId })
 *
 * Authentication is always automatic — every call is routed through the
 * shared `HttpClient`, which attaches `x-api-key` from `SupersoConfig`.
 * Application code never touches headers, `Authorization`, `Bearer`, or a
 * raw `/v1/payment/...` URL.
 *
 * FUTURE GATEWAY SUPPORT — this SDK's public API (`purchase`, `reversal`,
 * `preauthorize`, `commit`, `cancel`, `status`, `transaction(s)`, `hpp`)
 * maps directly onto the backend's gateway-agnostic `/v1/payment/*` routes,
 * which already dispatch internally to whichever gateway is configured for
 * the project (WaafiPay today; the `?gateway=` discovery query and
 * `PaymentGatewayName` type are already open string unions so Stripe,
 * PayPal, M-Pesa, or Razorpay can be selected the same way once the
 * backend implements them). No method here is WaafiPay-specific by name or
 * shape, so none of this public surface would need to change when another
 * gateway is added server-side.
 *
 * SCOPE — per docs/payment-gateways/waafipay.md cross-checked against
 * `backend/internal/modules/payment/sdk/routes/sdk_payment_routes.go` (the
 * complete `X-API-Key` route table — 10 routes), this SDK implements every
 * one of them: gateway discovery, purchase, reversal, preauthorize,
 * commit, cancel, HPP purchase, refund (exposed as `hpp.refund`), status
 * lookup, and single-transaction lookup.
 *
 * The following mission-requested operations are NOT exposed, because no
 * `X-API-Key`-authenticated route exists for them anywhere in the backend
 * — each has its own file explaining exactly why, following the same
 * "omit Admin-only, document clearly" pattern already used in the Storage,
 * Media, and AI SDKs:
 *  - `gateway.health()` / `health()` — Admin-JWT only (health.ts).
 *  - `transactions.list()` — Admin-JWT only (transactions.ts).
 *  - `analytics()` — Admin-JWT only (analytics.ts).
 *  - `logs()` — Admin-JWT only (logs.ts).
 *  - `webhooks` — zero real implementation anywhere in the backend
 *    (webhooks.ts).
 *
 * STRIPE — `payment.stripe` (docs/payment-gateways/stripe.md) is the
 * second gateway supported alongside WaafiPay, added without changing any
 * WaafiPay method, type, or behavior above. See stripe.ts for its full
 * scope and omissions.
 */
export class PaymentModule implements IPaymentModule, SdkModule {
  readonly gateway: GatewayModule;
  readonly hpp: HPPModule;
  readonly transactions: PaymentTransactionsModule;
  readonly stripe: StripeModule;

  constructor(readonly client: HttpClient) {
    this.gateway = new GatewayModule(client);
    this.hpp = new HPPModule(client);
    this.transactions = new PaymentTransactionsModule(client);
    this.stripe = new StripeModule(client, this.gateway);
  }

  purchase(request: PurchaseRequest, options?: CallOptions): Promise<PaymentResult> {
    return purchase(this.client, request, options);
  }

  reversal(request: ReversalRequest, options?: CallOptions): Promise<PaymentResult> {
    return reversal(this.client, request, options);
  }

  preauthorize(request: PreauthorizeRequest, options?: CallOptions): Promise<PaymentResult> {
    return preauthorize(this.client, request, options);
  }

  commit(request: CommitRequest, options?: CallOptions): Promise<PaymentResult> {
    return commit(this.client, request, options);
  }

  cancel(request: CancelRequest, options?: CallOptions): Promise<PaymentResult> {
    return cancel(this.client, request, options);
  }

  status(params: StatusLookupParams, options?: CallOptions): Promise<PaymentResult> {
    return status(this.client, params, options);
  }

  /** Alias for `payment.transactions.get(transactionId)` — matches the mission's literal `await payment.transaction()` ROOT API example. */
  transaction(transactionId: string, options?: CallOptions): Promise<Transaction> {
    return this.transactions.get(transactionId, options);
  }
}
