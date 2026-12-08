/**
 * Shared low-level helpers for the Notification module's submodules. Every
 * submodule (send, broadcast, trigger, inbox, templates, schedules, queue,
 * devices, preferences, providers, logs, analytics) routes its HTTP calls
 * through the shared `HttpClient` (see ../client/HttpClient.ts) directly —
 * this file exists only to hold the one small piece of logic every
 * submodule would otherwise duplicate: turning a params object into a
 * query-string-safe record by dropping `undefined` values.
 */

/**
 * Drops `undefined` values from a params object so they are never serialized
 * as a literal `"undefined"` query string entry by `buildQueryString`
 * (see ../utils/url.ts). Used by every list/query-parameter endpoint across
 * the Notification module instead of each submodule re-implementing it.
 */
export function toNotificationQuery<T extends object>(
  params?: T
): Record<string, string | number | boolean> | undefined {
  if (!params) return undefined;
  const query: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(params as Record<string, unknown>)) {
    if (value !== undefined) {
      query[key] = value as string | number | boolean;
    }
  }
  return query;
}

/**
 * Returns `body` without an empty/absent `user_id` (0.7.0): user-scoped
 * notification data takes the user from the access token, so `user_id` is
 * sent only when the caller actually supplied one.
 */
export function withOptionalUserId<T extends { user_id?: string }>(body: T): T {
  if (body.user_id) return body;
  const { user_id: _omit, ...rest } = body;
  void _omit;
  return rest as T;
}
