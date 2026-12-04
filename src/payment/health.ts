/**
 * `payment.health()` / `payment.gateway.health()` — INTENTIONALLY NOT
 * IMPLEMENTED.
 *
 * docs/payment-gateways/waafipay.md's "Health Checks" section describes a
 * gateway health-check endpoint (documented as `POST`) returning
 * healthy/unhealthy status. Confirmed directly against the backend: the
 * real registered route is
 * `GET /api/v1/projects/:projectId/payment/gateway/health` (a `GET`, not a
 * `POST` — the docs are stale here), in
 * `backend/internal/modules/payment/routes/payment_routes.go`, under
 * Admin-JWT (`Authorization: Bearer <JWT>`) authentication. It calls
 * WaafiPay's `HPP_GETTRANINFO` with a dummy reference and persists
 * `health_status`/`health_message`/`health_checked_at` on the gateway row.
 * `backend/internal/modules/payment/sdk/routes/sdk_payment_routes.go` — the
 * complete `X-API-Key` route table this SDK is built against — registers no
 * health route at all.
 *
 * A `Health` type is intentionally NOT exported here either, since there is
 * no `X-API-Key`-reachable endpoint that would ever return one. Gateway
 * health should be checked by an Admin-authenticated caller (e.g. the
 * dashboard itself), not through this API-key-scoped SDK.
 */
export {};
