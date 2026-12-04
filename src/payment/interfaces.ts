import {
  CancelRequest,
  CapturePaymentIntentRequest,
  CommitRequest,
  CreateCheckoutSessionRequest,
  CreateCustomerRequest,
  CreateRefundRequest,
  CreateSetupIntentRequest,
  GatewayQueryParams,
  HPPPurchaseRequest,
  HPPRefundRequest,
  PaymentIntentRequest,
  PreauthorizeRequest,
  PurchaseRequest,
  ReversalRequest,
  StatusLookupParams,
} from './requests.js';
import { Gateway, HPPPurchase, HPPRefund, PaymentResult, Transaction } from './responses.js';
import { CallOptions, CheckoutSession, Customer, PaymentIntent, PollingOptions, PollingResult, Refund, SetupIntent, StripeGateway } from './types.js';

/** docs/payment-gateways/waafipay.md "SDK API" — `GET /v1/payment/gateway`. `health()` is intentionally NOT part of this interface — see gateway.ts's header comment. */
export interface IGatewayModule {
  get(params?: GatewayQueryParams, options?: CallOptions): Promise<Gateway>;
}

/** docs/payment-gateways/waafipay.md "SDK API" — `POST /v1/payment/hpp/purchase` and `POST /v1/payment/refund`. */
export interface IHPPModule {
  purchase(request: HPPPurchaseRequest, options?: CallOptions): Promise<HPPPurchase>;
  refund(request: HPPRefundRequest, options?: CallOptions): Promise<HPPRefund>;
}

/** docs/payment-gateways/waafipay.md "SDK API" — `GET /v1/payment/transaction/:id`. `list()` is intentionally NOT part of this interface — see transactions.ts's header comment. */
export interface IPaymentTransactionsModule {
  get(transactionId: string, options?: CallOptions): Promise<Transaction>;
}

/** The full `payment` surface composed by `PaymentModule` (payment.ts). */
export interface IPaymentModule {
  gateway: IGatewayModule;
  hpp: IHPPModule;
  transactions: IPaymentTransactionsModule;
  /** The Stripe gateway surface (docs/payment-gateways/stripe.md) — coexists alongside WaafiPay under the same `payment` module. */
  stripe: IStripeModule;
  purchase(request: PurchaseRequest, options?: CallOptions): Promise<PaymentResult>;
  reversal(request: ReversalRequest, options?: CallOptions): Promise<PaymentResult>;
  preauthorize(request: PreauthorizeRequest, options?: CallOptions): Promise<PaymentResult>;
  commit(request: CommitRequest, options?: CallOptions): Promise<PaymentResult>;
  cancel(request: CancelRequest, options?: CallOptions): Promise<PaymentResult>;
  status(params: StatusLookupParams, options?: CallOptions): Promise<PaymentResult>;
  transaction(transactionId: string, options?: CallOptions): Promise<Transaction>;
}

// ── Stripe interfaces ────────────────────────────────────────────────────
//
// docs/payment-gateways/stripe.md, confirmed against
// `backend/internal/modules/stripe/sdk/routes/sdk_routes.go` (the complete
// `X-API-Key` route table — 9 routes). Prefixed `IStripe*` — WaafiPay's
// `IGatewayModule`/`IHPPModule`/`IPaymentTransactionsModule` above are
// unrelated, differently-shaped interfaces, so no rename was needed for
// collision avoidance here; the prefix is purely for readability given how
// many modules this file now declares.

/** `payment.stripe.gateway` — a Stripe-scoped convenience over the shared `payment.gateway.get({ gateway: 'stripe' })` (stripe-gateway.ts). No new HTTP logic; delegates to the same `GatewayModule`. */
export interface IStripeGatewayModule {
  get(options?: CallOptions): Promise<StripeGateway>;
}

/** `payment.stripe.paymentIntents` — `POST /v1/stripe/payment-intents`, `GET /v1/stripe/payment-intents/:piId`, `POST .../capture`, `POST .../cancel`. */
export interface IStripePaymentIntentsModule {
  create(request: PaymentIntentRequest, options?: CallOptions): Promise<PaymentIntent>;
  get(piId: string, options?: CallOptions): Promise<PaymentIntent>;
  capture(piId: string, request?: CapturePaymentIntentRequest, options?: CallOptions): Promise<PaymentIntent>;
  cancel(piId: string, options?: CallOptions): Promise<PaymentIntent>;
}

/** `payment.stripe.customers` — `POST /v1/stripe/customers`, `GET /v1/stripe/customers/:customerId`. `list()` is intentionally NOT part of this interface — see customers.ts's header comment. */
export interface IStripeCustomersModule {
  create(request: CreateCustomerRequest, options?: CallOptions): Promise<Customer>;
  get(customerId: string, options?: CallOptions): Promise<Customer>;
}

/** `payment.stripe.setupIntents` — `POST /v1/stripe/setup-intents`. */
export interface IStripeSetupIntentsModule {
  create(request: CreateSetupIntentRequest, options?: CallOptions): Promise<SetupIntent>;
}

/** `payment.stripe.checkout` — `POST /v1/stripe/checkout-sessions`. `get()` is intentionally NOT part of this interface — see checkout.ts's header comment. */
export interface IStripeCheckoutModule {
  create(request: CreateCheckoutSessionRequest, options?: CallOptions): Promise<CheckoutSession>;
}

/** `payment.stripe.refunds` — `POST /v1/stripe/refund`. */
export interface IStripeRefundsModule {
  create(request: CreateRefundRequest, options?: CallOptions): Promise<Refund>;
}

/** `payment.stripe.polling` — pure client-side convenience over `paymentIntents.get()` (polling.ts). Never makes a request of its own beyond the same `GET /v1/stripe/payment-intents/:piId` the caller could call directly. */
export interface IStripePollingModule {
  /** Polls until `succeeded`/`canceled` or the configured timeout elapses, then resolves. */
  wait(piId: string, options?: PollingOptions): Promise<PollingResult>;
  /** A single status check — a thin alias for `paymentIntents.get()`, kept under `polling` for discoverability. */
  status(piId: string): Promise<PaymentIntent>;
  /** Polls in the background, invoking `onUpdate` after every poll (whether or not the status changed) until a terminal status or timeout. Returns a function that cancels polling early. */
  watch(piId: string, onUpdate: (paymentIntent: PaymentIntent) => void, options?: PollingOptions): () => void;
}

/** The full `payment.stripe` surface composed by `StripeModule` (stripe.ts). */
export interface IStripeModule {
  gateway: IStripeGatewayModule;
  paymentIntents: IStripePaymentIntentsModule;
  customers: IStripeCustomersModule;
  setupIntents: IStripeSetupIntentsModule;
  checkout: IStripeCheckoutModule;
  refunds: IStripeRefundsModule;
  polling: IStripePollingModule;
}
