/**
 * Webhook registration/receipt handling — INTENTIONALLY NOT IMPLEMENTED.
 *
 * docs/payment-gateways/waafipay.md's "Webhooks" section documents a full
 * incoming-webhook flow: `POST /v1/payment/webhooks/:projectId`, an
 * HMAC-SHA256 signature via the `X-Webhook-Signature` header (signature
 * input `{timestamp}.{event_id}.{raw_body}`), a 5-minute staleness window,
 * unsigned `webhook.test` events, and replay protection keyed on
 * `(project_id, event_id)`.
 *
 * Confirmed directly against the backend: there is NO route registration
 * anywhere — SDK or Admin — for any `/webhooks` path in the payment
 * module. The `payment_webhook_registrations` and `payment_webhook_logs`
 * database tables exist in migrations, but no handler, service method, or
 * route wires them up. This is dead schema, not a working feature.
 *
 * Implementing `payment.webhooks.*` methods or a signature-verification
 * helper against this documentation would ship a client for an endpoint
 * that returns 404 against every real deployment of this backend. No such
 * methods are exposed. If/when the backend implements this flow, this file
 * is where the corresponding SDK surface would be added.
 */
export {};
