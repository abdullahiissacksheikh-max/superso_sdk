import { SupersoConfig } from '../config/index.js';
import { ApiResponse, HttpMethod, RequestOptions } from '../types/index.js';
import { errorFromResponse, NetworkError, SupersoError } from '../errors/index.js';
import { buildQueryString } from '../utils/index.js';

/**
 * HttpClient is the ONLY component in the SDK allowed to build headers,
 * resolve URLs, or issue network requests. Every service module (auth,
 * database, storage, realtime, media, notifications, payment, ai) receives
 * the same HttpClient instance and must route every request through it.
 *
 * This guarantees, SDK-wide:
 *  - `x-api-key` is attached automatically whenever an API key is configured.
 *  - `Authorization: Bearer <token>` is attached automatically whenever an
 *    access token has been set via `setAccessToken()`.
 *  - Base URL + path joining happens in exactly one place.
 *  - Errors are mapped to the shared SupersoError hierarchy consistently.
 *
 * No module should ever construct headers, concatenate URLs, or call
 * `fetch` directly — always go through this client.
 */
export class HttpClient {
  constructor(private readonly config: SupersoConfig) {}

  /** Resolves a resource path against the configured base URL. */
  resolveUrl(path: string): string {
    return this.config.resolveUrl(path);
  }

  /** Returns the configured project/application API key, if any. Used by modules
   *  (e.g. Realtime) that need to attach it somewhere other than the `x-api-key`
   *  header — for example a WebSocket handshake query parameter. */
  getApiKey(): string | undefined {
    return this.config.apiKey;
  }

  // ── Token management passthroughs ───────────────────────────────────
  // SupersoConfig remains the single source of truth for tokens. Modules
  // (e.g. AuthModule's TokensModule) call these instead of touching config
  // directly, so there is exactly one code path for token storage.

  /** Stores the access token (JWT) sent as `Authorization: Bearer <token>`. */
  setAccessToken(accessToken: string): void {
    this.config.setAccessToken(accessToken);
  }

  /** Returns the currently stored access token, if any. */
  getAccessToken(): string | undefined {
    return this.config.getAccessToken();
  }

  /** Clears the stored access token, e.g. on logout. */
  clearAccessToken(): void {
    this.config.clearAccessToken();
  }

  /** Stores the refresh token used to obtain new access tokens. */
  setRefreshToken(refreshToken: string): void {
    this.config.setRefreshToken(refreshToken);
  }

  /** Returns the currently stored refresh token, if any. */
  getRefreshToken(): string | undefined {
    return this.config.getRefreshToken();
  }

  /** Clears the stored refresh token, e.g. on logout. */
  clearRefreshToken(): void {
    this.config.clearRefreshToken();
  }

  get<T = unknown>(path: string, options?: RequestOptions): Promise<ApiResponse<T>> {
    return this.send<T>('GET', path, undefined, options);
  }

  post<T = unknown>(path: string, body?: unknown, options?: RequestOptions): Promise<ApiResponse<T>> {
    return this.send<T>('POST', path, body, options);
  }

  /**
   * Like `post()`, but for a `FormData` body (multipart/form-data uploads —
   * e.g. Storage's `POST /files/upload`). The body is passed to `fetch`
   * untouched (never JSON-stringified) and no `Content-Type` header is set,
   * so the runtime (browser `fetch`, Node's `undici`, etc.) generates
   * `multipart/form-data; boundary=...` itself — required for the server to
   * parse the body at all. This is the ONLY other body-encoding path the
   * shared client supports, alongside the default JSON encoding used by
   * every other method; no module should ever call `fetch` directly to work
   * around this.
   */
  postFormData<T = unknown>(path: string, formData: FormData, options?: RequestOptions): Promise<ApiResponse<T>> {
    return this.send<T>('POST', path, formData, options);
  }

  put<T = unknown>(path: string, body?: unknown, options?: RequestOptions): Promise<ApiResponse<T>> {
    return this.send<T>('PUT', path, body, options);
  }

  patch<T = unknown>(path: string, body?: unknown, options?: RequestOptions): Promise<ApiResponse<T>> {
    return this.send<T>('PATCH', path, body, options);
  }

  delete<T = unknown>(path: string, body?: unknown, options?: RequestOptions): Promise<ApiResponse<T>> {
    return this.send<T>('DELETE', path, body, options);
  }

  /** Generic escape hatch — prefer the verb-specific methods above. */
  request<T = unknown>(method: HttpMethod, path: string, body?: unknown, options?: RequestOptions): Promise<ApiResponse<T>> {
    return this.send<T>(method, path, body, options);
  }

  private buildHeaders(extra?: Record<string, string>, isFormData = false): Record<string, string> {
    const headers: Record<string, string> = {
      // A FormData body must NOT get an explicit Content-Type here — the
      // runtime sets `multipart/form-data; boundary=...` itself when it
      // sees the body is a FormData instance. Setting it manually (without
      // the boundary fetch would generate) breaks server-side multipart
      // parsing entirely.
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...this.config.defaultHeaders,
      ...extra,
    };

    if (this.config.apiKey) {
      headers['x-api-key'] = this.config.apiKey;
    }

    const token = this.config.getAccessToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    return headers;
  }

  private async send<T>(
    method: HttpMethod,
    path: string,
    body: unknown,
    options?: RequestOptions
  ): Promise<ApiResponse<T>> {
    const query = options?.query ? buildQueryString(options.query) : '';
    const url = this.resolveUrl(path) + query;
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
    const headers = this.buildHeaders(options?.headers, isFormData);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs);
    // Honour both the caller's signal and the SDK timeout by forwarding
    // caller abort events to the controller; works in all environments.
    const callerSignal = options?.signal;
    const abort = () => controller.abort();
    callerSignal?.addEventListener('abort', abort, { once: true });
    if (callerSignal?.aborted) controller.abort();
    const signal = controller.signal;

    let response: Response;
    let text: string;
    try {
      response = await fetch(url, {
        method,
        headers,
        body: body === undefined ? undefined : isFormData ? (body as FormData) : JSON.stringify(body),
        signal,
      });
      text = await response.text();
    } catch (err) {
      // fetch() rejects with a bare TypeError ("Failed to fetch" / "Load failed")
      // for transport failures AND for requests the browser blocks (CORS
      // preflight, mixed content). Name the operation so the failing request
      // can be found; the path carries ids only (credentials travel in headers).
      const reason = err instanceof Error ? err.message : 'Network request failed.';
      throw new NetworkError(`${method} ${path} failed before a response was received: ${reason}`, err);
    } finally {
      clearTimeout(timeout);
      callerSignal?.removeEventListener('abort', abort);
    }

    const json = text ? safeJsonParse(text) : undefined;

    if (!response.ok) {
      throw errorFromResponse(response.status, extractErrorMessage(json, response.statusText), json);
    }

    // Only the application Functions routes bind a success status to a
    // receipt kind. Preserve the established transport for other services.
    const invoke = method === 'POST' && /^\/functions\/[^/]+\/invoke$/.test(path);
    const cancelExecution = method === 'POST' && /^\/functions\/executions\/[^/]+\/cancel$/.test(path);
    const readExecution = method === 'GET' && /^\/functions\/executions\/[^/]+(?:\/result)?$/.test(path);
    if (invoke || cancelExecution || readExecution) {
      const envelope = json as { success?: unknown; message?: unknown; data?: { kind?: unknown } } | null;
      const kind = envelope?.data?.kind;
      let expected: number | undefined = cancelExecution ? 202 : 200;
      if (invoke) {
        expected = kind === 'accepted' ? 202 : kind === 'completed' ? 200 : undefined;
      }
      if (envelope?.success !== true || typeof envelope.message !== 'string' || response.status !== expected) {
        throw new SupersoError({message:'Invalid Functions response.', code:'INVALID_RESPONSE'});
      }
    }

    return (json ?? { success: true, message: '', data: undefined }) as ApiResponse<T>;
  }
}

function safeJsonParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return { success: false, message: text };
  }
}

/**
 * Extracts a human-readable error message from an error body. Different
 * Superso services document slightly different error envelopes — Auth uses
 * a flat `{ message }`, Database uses a nested `{ error: { code, message } }`
 * — so this checks both shapes rather than forcing every module to
 * re-implement the same extraction logic.
 */
function extractErrorMessage(json: unknown, fallback: string): string {
  if (json && typeof json === 'object') {
    const body = json as { message?: unknown; error?: { message?: unknown } };
    if (typeof body.message === 'string' && body.message.length > 0) {
      return body.message;
    }
    if (body.error && typeof body.error === 'object' && typeof body.error.message === 'string') {
      return body.error.message;
    }
  }
  return fallback || 'Request failed.';
}
