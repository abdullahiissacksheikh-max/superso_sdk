/**
 * `payment.analytics()` — INTENTIONALLY NOT IMPLEMENTED.
 *
 * docs/payment-gateways/waafipay.md's "Analytics" section describes
 * `GET /api/v1/projects/:projectId/payment/analytics`, returning aggregated
 * payment metrics (volume, success rate, revenue by gateway, etc.).
 * Confirmed directly against the backend: this route is registered only in
 * `backend/internal/modules/payment/routes/payment_routes.go`, under
 * Admin-JWT (`Authorization: Bearer <JWT>`) authentication.
 * `backend/internal/modules/payment/sdk/routes/sdk_payment_routes.go` — the
 * complete `X-API-Key` route table this SDK is built against — registers no
 * analytics route at all.
 *
 * A `PaymentAnalytics` type is intentionally NOT exported here either,
 * since there is no `X-API-Key`-reachable endpoint that would ever return
 * one. Calling `payment.analytics()` would require this SDK to either
 * fabricate a response shape or silently switch to a different
 * authentication model than every other method in this module uses — both
 * unacceptable. If project analytics need to be surfaced to end users, they
 * should be fetched by an Admin-authenticated caller (e.g. the dashboard
 * backend itself), not through this API-key-scoped SDK.
 */

/**
 * `payment.stripe.analytics()` — INTENTIONALLY NOT IMPLEMENTED.
 *
 * docs/payment-gateways/stripe.md §17 "Analytics Mapping" documents only
 * SQL aggregation formulas (revenue, transaction, refund, and customer
 * metrics computed directly against the `stripe_*` tables) for the Admin
 * Dashboard's own analytics views. Confirmed directly against the backend:
 * there is no `/analytics` route registered anywhere for the Stripe
 * module — not in
 * `backend/internal/modules/stripe/sdk/routes/sdk_routes.go` (the complete
 * `X-API-Key` route table) and not in
 * `backend/internal/modules/stripe/routes/admin_routes.go` (the complete
 * Admin-JWT route table) either. This is a stronger case than WaafiPay's
 * `payment.analytics()` above (which is at least Admin-reachable) — for
 * Stripe, no REST endpoint of any kind exists, so no `payment.stripe.analytics()`
 * method or `Analytics`/`PaymentAnalytics`-shaped type is exported here.
 * Computing these metrics requires direct database access, which is
 * outside the scope of any HTTP-based SDK.
 */
export {};
