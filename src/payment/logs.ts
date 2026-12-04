/**
 * `payment.logs()` — INTENTIONALLY NOT IMPLEMENTED.
 *
 * docs/payment-gateways/waafipay.md's "Logs" section describes
 * `GET /api/v1/projects/:projectId/payment/logs`, returning a paginated,
 * filterable payment audit log. Confirmed directly against the backend:
 * this route is registered only in
 * `backend/internal/modules/payment/routes/payment_routes.go`, under
 * Admin-JWT (`Authorization: Bearer <JWT>`) authentication.
 * `backend/internal/modules/payment/sdk/routes/sdk_payment_routes.go` — the
 * complete `X-API-Key` route table this SDK is built against — registers no
 * logs route at all.
 *
 * A `PaymentLog` type is intentionally NOT exported here either, since
 * there is no `X-API-Key`-reachable endpoint that would ever return one.
 * Payment audit logs should be retrieved by an Admin-authenticated caller,
 * not through this API-key-scoped SDK.
 */

/**
 * `payment.stripe.logs()` — INTENTIONALLY NOT IMPLEMENTED.
 *
 * docs/payment-gateways/stripe.md documents no dedicated audit-log
 * endpoint anywhere for the Stripe module. Confirmed directly against the
 * backend: there is no `/logs` route registered in either
 * `backend/internal/modules/stripe/sdk/routes/sdk_routes.go` (the complete
 * `X-API-Key` route table) or
 * `backend/internal/modules/stripe/routes/admin_routes.go` (the complete
 * Admin-JWT route table). The closest equivalent is the individual
 * `list*`/`get*` Admin endpoints for PaymentIntents, Customers,
 * SetupIntents, Checkout Sessions, and Refunds — an audit trail exists
 * only implicitly, as the `stripe_*` tables themselves. No
 * `payment.stripe.logs()` method or `PaymentLog`-shaped type is exported
 * here, since there is no endpoint of any kind for it to wrap.
 */
export {};
