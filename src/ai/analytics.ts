/**
 * Analytics — INTENTIONALLY NOT IMPLEMENTED.
 *
 * docs/ai.md's "Analytics" entry (under "Admin Dashboard Pages") describes
 * "Breakdown by provider and model over 24h / 7d / 30d / 90d" as a
 * dashboard page only — no request/response shape, path, or method is
 * documented. Cross-checking the backend confirms this is real, but
 * exclusively behind the Admin Dashboard JWT API:
 *
 *   GET /api/v1/projects/:projectId/ai/analytics?period=24h|7d|30d|90d
 *   (handler.GetAnalytics)
 *
 * `backend/internal/modules/ai/sdk/routes/sdk_routes.go` — the complete
 * `X-API-Key` route table for this module — registers exactly one route,
 * `POST /chat`. There is no SDK-authenticated way to read analytics, so
 * `ai.analytics` is not exposed by `AIModule` (see ai.ts's header comment
 * for the full scope decision).
 */
export {};
