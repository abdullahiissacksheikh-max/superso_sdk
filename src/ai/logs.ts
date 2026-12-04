/**
 * Logs — INTENTIONALLY NOT IMPLEMENTED.
 *
 * docs/ai.md's "Logs" entry (under "Admin Dashboard Pages") describes
 * "Paginated log of every AI request (no credentials stored)" as a
 * dashboard page only — no request/response shape, path, or method is
 * documented. Cross-checking the backend confirms this is real, but
 * exclusively behind the Admin Dashboard JWT API:
 *
 *   GET /api/v1/projects/:projectId/ai/logs?provider=&model=&success=&limit=&offset=
 *   (handler.ListLogs)
 *
 * `backend/internal/modules/ai/sdk/routes/sdk_routes.go` — the complete
 * `X-API-Key` route table for this module — registers exactly one route,
 * `POST /chat`. There is no SDK-authenticated way to list/search/filter
 * usage logs, so `ai.logs` is not exposed by `AIModule` (see ai.ts's
 * header comment for the full scope decision).
 */
export {};
