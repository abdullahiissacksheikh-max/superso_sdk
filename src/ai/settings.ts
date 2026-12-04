/**
 * Settings — INTENTIONALLY NOT IMPLEMENTED.
 *
 * docs/ai.md's "Settings" entry (under "Admin Dashboard Pages") describes
 * "SDK endpoint details, architecture diagram, security notes" — this is a
 * static, informational dashboard page, not a distinct backend resource.
 * Cross-checking the backend confirms there is no "settings" route at all
 * for the AI module — neither SDK nor Admin, nowhere in
 * `backend/internal/modules/ai/routes/admin_routes.go` or
 * `backend/internal/modules/ai/sdk/routes/sdk_routes.go`. The dashboard
 * page is assembled client-side from the same static information
 * docs/ai.md itself documents (the SDK endpoint `POST /v1/ai/chat`, the
 * `X-API-Key` header requirement, the architecture diagram, and the
 * "Security Guarantees" section) — all of which is already reproduced in
 * this SDK's own documentation and `SupersoConfig`, so there is nothing
 * left to fetch. `ai.settings` is not exposed by `AIModule` (see ai.ts's
 * header comment for the full scope decision).
 */
export {};
