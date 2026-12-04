/**
 * Limits — INTENTIONALLY NOT IMPLEMENTED.
 *
 * docs/ai.md documents the CONCEPT of usage limits in detail ("Usage
 * Limits": daily/weekly/monthly token limits, a daily request limit, `0`
 * meaning unlimited — enforced server-side before every provider call, and
 * surfaced to `ai.chat()` callers as a `LimitExceededError`, HTTP 429, when
 * exceeded — see errors.ts). What it does NOT document is any endpoint to
 * *read* those configured caps. Cross-checking the backend confirms
 * reading/writing limits is real, but exclusively behind the Admin
 * Dashboard JWT API:
 *
 *   GET  /api/v1/projects/:projectId/ai/limits   (handler.GetLimits)
 *   POST /api/v1/projects/:projectId/ai/limits   (handler.SaveLimits)
 *
 * `backend/internal/modules/ai/sdk/routes/sdk_routes.go` — the complete
 * `X-API-Key` route table for this module — registers exactly one route,
 * `POST /chat`. There is no SDK-authenticated way to read a project's
 * configured limits or "unlimited" status ahead of time, so `ai.limits` is
 * not exposed by `AIModule` (see ai.ts's header comment for the full scope
 * decision). Callers still learn about an exceeded limit reactively, via
 * `LimitExceededError` on `ai.chat()`.
 */
export {};
