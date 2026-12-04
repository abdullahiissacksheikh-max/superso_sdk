/**
 * Shared URL helpers. These are used exclusively by SupersoConfig and
 * HttpClient — no module should build query strings or join paths itself.
 */

/** Serializes a plain object into a `?a=1&b=2` query string, skipping undefined/null. */
export function buildQueryString(query: Record<string, string | number | boolean | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null) {
      params.append(key, String(value));
    }
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

/** Joins path segments into a single leading-slash path without double slashes. */
export function joinPath(...segments: string[]): string {
  return (
    '/' +
    segments
      .map((s) => s.replace(/^\/+|\/+$/g, ''))
      .filter(Boolean)
      .join('/')
  );
}
