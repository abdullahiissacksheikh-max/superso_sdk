/**
 * Shared low-level helpers for the Storage module's submodules. Every
 * submodule (bucket, file, upload, chunked) routes its HTTP calls through
 * the shared `HttpClient` (see ../client/HttpClient.ts) directly — this
 * file exists only to hold the one small piece of logic every submodule
 * would otherwise duplicate: turning a params object into a
 * query-string-safe record by dropping `undefined` values.
 */

export function toStorageQuery<T extends object>(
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
