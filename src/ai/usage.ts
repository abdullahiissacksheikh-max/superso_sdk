/**
 * Usage — INTENTIONALLY NOT IMPLEMENTED.
 *
 * docs/ai.md's "Usage" entry (under "Admin Dashboard Pages") describes
 * "Token and request consumption vs. configured limits" as a dashboard
 * page only — no request/response shape, path, or method is documented.
 * Cross-checking the backend confirms this is real, but exclusively
 * behind the Admin Dashboard JWT API:
 *
 *   GET /api/v1/projects/:projectId/ai/usage   (handler.GetUsageSummary)
 *
 * `backend/internal/modules/ai/sdk/routes/sdk_routes.go` — the complete
 * `X-API-Key` route table for this module — registers exactly one route,
 * `POST /chat`. There is no SDK-authenticated way to read a project's
 * current/daily/weekly/monthly usage, so `ai.usage` is not exposed by
 * `AIModule` (see ai.ts's header comment for the full scope decision).
 */
export {};
