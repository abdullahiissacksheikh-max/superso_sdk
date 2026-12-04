import { HttpClient } from '../client/index.js';
import { ApiResponse } from '../types/index.js';
import { AuthSession } from './types.js';

/**
 * Automatic session capture (v0.2.8).
 *
 * ROOT CAUSE this fixes: every authentication entry point
 * (`auth.login()`, `auth.register()`, `auth.email.*`, `auth.phone.*`,
 * `auth.otp.verify()`, `auth.refresh()`) returned the `AuthSession` —
 * containing `access_token` / `refresh_token` — but never STORED it. The
 * application was expected to notice this and call
 * `auth.tokens.setAccessToken(res.data.access_token)` itself. Any app that
 * did not do so left the shared `HttpClient` with no token, which meant:
 *
 *   - REST calls silently went out without `Authorization: Bearer …`, and
 *   - `MediaConnection.buildUrl()`'s `token: client.getAccessToken()` was
 *     `undefined`, so the Media WebSocket carried no identity and the
 *     backend correctly recorded the participant as a Guest
 *     (`has_query_token=false` / `authenticated=false` in the signalling
 *     logs).
 *
 * The user was authenticated; the SDK simply never told itself. Per the
 * v0.2.8 rule that the application must never wire identity by hand, tokens
 * are now captured automatically at the single point every auth response
 * flows through.
 *
 * This is additive and non-breaking: the response object is returned
 * unchanged, so existing code that manually calls `setAccessToken()` keeps
 * working — it simply sets the same value that is already there.
 */

/** Narrow structural check — avoids trusting the declared type at runtime. */
function hasTokens(value: unknown): value is AuthSession {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.access_token === 'string' || typeof v.refresh_token === 'string';
}

/**
 * Stores any tokens present on an auth response into the shared HttpClient,
 * then returns the response untouched.
 *
 * Only non-empty string tokens are stored, so a partial response (for
 * example an OTP step that returns no refresh token) never clears a token
 * that is already held.
 */
export function captureSession<T>(client: HttpClient, response: ApiResponse<T>): ApiResponse<T> {
  const data: unknown = response?.data;
  if (!hasTokens(data)) return response;

  if (typeof data.access_token === 'string' && data.access_token !== '') {
    client.setAccessToken(data.access_token);
  }
  if (typeof data.refresh_token === 'string' && data.refresh_token !== '') {
    client.setRefreshToken(data.refresh_token);
  }
  return response;
}

/** Promise-aware wrapper: `return withSessionCapture(client, this.client.post(...))`. */
export function withSessionCapture<T>(
  client: HttpClient,
  promise: Promise<ApiResponse<T>>,
): Promise<ApiResponse<T>> {
  return promise.then((response) => captureSession(client, response));
}
