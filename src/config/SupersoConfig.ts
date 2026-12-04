/**
 * SupersoConfig is the single source of truth for connection settings shared
 * by every service module (auth, database, storage, realtime, media,
 * notifications, payment, ai). No module keeps its own copy of baseUrl,
 * apiKey, headers, or the access token — everything is read from this
 * instance through the shared HttpClient.
 */

export interface SupersoConfigOptions {
  /** Versioned API base URL, e.g. "https://api.superso.live/v1". Local and custom bases are supported. */
  baseUrl: string;
  /** Project/application API key, sent as `x-api-key` on every request. */
  apiKey?: string;
  /** Optional initial access token (JWT), sent as `Authorization: Bearer`. */
  accessToken?: string;
  /** Optional initial refresh token, used to obtain new access tokens. */
  refreshToken?: string;
  /** Extra headers merged into every request. */
  defaultHeaders?: Record<string, string>;
  /** Per-request timeout in milliseconds. Defaults to 30000. */
  timeoutMs?: number;
}

export class SupersoConfig {
  private _baseUrl: string;
  private _apiKey?: string;
  private _accessToken?: string;
  private _refreshToken?: string;
  private readonly _defaultHeaders: Record<string, string>;
  private readonly _timeoutMs: number;

  constructor(options: SupersoConfigOptions) {
    if (!options.baseUrl) {
      throw new Error('Superso: `baseUrl` is required to initialize the SDK.');
    }
    this._baseUrl = stripTrailingSlash(options.baseUrl);
    this._apiKey = options.apiKey;
    this._accessToken = options.accessToken;
    this._refreshToken = options.refreshToken;
    this._defaultHeaders = { ...options.defaultHeaders };
    this._timeoutMs = options.timeoutMs ?? 30_000;
  }

  get baseUrl(): string {
    return this._baseUrl;
  }

  get apiKey(): string | undefined {
    return this._apiKey;
  }

  get defaultHeaders(): Record<string, string> {
    return { ...this._defaultHeaders };
  }

  get timeoutMs(): number {
    return this._timeoutMs;
  }

  /** Updates the project/application API key used on every request. */
  setApiKey(apiKey: string): void {
    this._apiKey = apiKey;
  }

  /** Stores the access token (JWT) to be sent as `Authorization: Bearer <token>`. */
  setAccessToken(accessToken: string): void {
    this._accessToken = accessToken;
  }

  /** Clears the stored access token, e.g. on logout. */
  clearAccessToken(): void {
    this._accessToken = undefined;
  }

  /** Returns the currently stored access token, if any. */
  getAccessToken(): string | undefined {
    return this._accessToken;
  }

  /** Stores the refresh token used to obtain new access tokens. */
  setRefreshToken(refreshToken: string): void {
    this._refreshToken = refreshToken;
  }

  /** Clears the stored refresh token, e.g. on logout. */
  clearRefreshToken(): void {
    this._refreshToken = undefined;
  }

  /** Returns the currently stored refresh token, if any. */
  getRefreshToken(): string | undefined {
    return this._refreshToken;
  }

  /**
   * Resolves a resource path (e.g. "/auth/login") against the configured
   * base URL. This is the ONLY place baseUrl + path concatenation happens —
   * no module should ever build URLs manually.
   */
  resolveUrl(path: string): string {
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    return `${this._baseUrl}${cleanPath}`;
  }
}

function stripTrailingSlash(url: string): string {
  return url.endsWith('/') ? url.slice(0, -1) : url;
}
