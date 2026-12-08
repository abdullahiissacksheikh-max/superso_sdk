/**
 * SupersoConfig is the single source of truth for connection settings shared
 * by every service module (auth, database, storage, realtime, media,
 * notifications, payment, ai). No module keeps its own copy of baseUrl,
 * apiKey, headers, or the access token — everything is read from this
 * instance through the shared HttpClient.
 */

import { ConfigurationError } from '../errors/SupersoError.js';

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
  private readonly _versioned: boolean;
  private _apiKey?: string;
  private _accessToken?: string;
  private _refreshToken?: string;
  private readonly _defaultHeaders: Record<string, string>;
  private readonly _timeoutMs: number;

  constructor(options: SupersoConfigOptions) {
    if (!options.baseUrl || !String(options.baseUrl).trim()) {
      // Same message as 0.5.2; now a ConfigurationError (still an Error).
      throw new ConfigurationError('Superso: `baseUrl` is required to initialize the SDK.');
    }
    const normalized = normalizeBaseUrl(String(options.baseUrl));
    this._baseUrl = normalized.url;
    this._versioned = normalized.versioned;
    if (!this._versioned) {
      warnOnce(
        `Superso: baseUrl "${this._baseUrl}" has no API version segment. ` +
          'Use the versioned base, e.g. "https://api.superso.live/v1". ' +
          'Unversioned bases are deprecated and will be rejected in 0.6.0.'
      );
    }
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
    // Endpoint paths are relative to the versioned base and never carry a
    // version themselves (exactly one /v1 in every request URL).
    if (/^\/v\d+(\/|$)/.test(cleanPath) || cleanPath.includes('//')) {
      throw new ConfigurationError(`Superso internal error: endpoint path "${cleanPath}" must be relative to the versioned baseUrl.`);
    }
    // 0.5.2 compatibility: the payment module used absolute /v1 paths, so
    // apps that configured an unversioned origin for payments got working
    // payment URLs. Keep exactly those wire URLs for unversioned bases.
    if (!this._versioned && /^\/(payment|stripe)(\/|$)/.test(cleanPath)) {
      return `${this._baseUrl}/v1${cleanPath}`;
    }
    return `${this._baseUrl}${cleanPath}`;
  }

  /** True when the base URL ends with an API version segment such as `/v1`. */
  get isVersioned(): boolean {
    return this._versioned;
  }
}

const warned = new Set<string>();
function warnOnce(message: string): void {
  if (warned.has(message)) return;
  warned.add(message);
  if (typeof console !== 'undefined' && typeof console.warn === 'function') console.warn(message);
}

/**
 * Validates and normalizes a base URL (one shared contract with the Flutter
 * SDK): absolute http(s) URL with a host, or a same-origin relative path
 * starting with "/" (browser proxies); no credentials, query or fragment;
 * no empty, "." or ".." segments; no repeated version segment; trailing
 * slashes removed.
 */
export function normalizeBaseUrl(input: string): { url: string; versioned: boolean } {
  const raw = input.trim();
  let pathname: string;
  let prefix: string;
  if (raw.startsWith('/') && !raw.startsWith('//')) {
    if (/[?#]/.test(raw)) throw new ConfigurationError('Superso: `baseUrl` must not contain a query or fragment.');
    prefix = '';
    pathname = raw;
  } else {
    if (!/^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(raw) || raw.includes('\\')) {
      throw new ConfigurationError(`Superso: \`baseUrl\` "${raw}" is not a valid URL. Use e.g. "https://api.superso.live/v1".`);
    }
    let u: URL;
    try {
      u = new URL(raw);
    } catch {
      throw new ConfigurationError(`Superso: \`baseUrl\` "${raw}" is not a valid URL. Use e.g. "https://api.superso.live/v1".`);
    }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      throw new ConfigurationError('Superso: `baseUrl` must use http or https.');
    }
    if (!u.hostname) throw new ConfigurationError('Superso: `baseUrl` must include a host.');
    if (u.username || u.password) throw new ConfigurationError('Superso: `baseUrl` must not contain credentials.');
    if (u.search || u.hash || raw.includes('?') || raw.includes('#')) {
      throw new ConfigurationError('Superso: `baseUrl` must not contain a query or fragment.');
    }
    prefix = `${u.protocol}//${u.host}`;
    // Take the path from the raw string: URL() would silently resolve "."
    // and ".." segments, hiding a malformed configuration.
    const afterScheme = raw.slice(raw.indexOf('//') + 2);
    const slash = afterScheme.indexOf('/');
    pathname = slash >= 0 ? afterScheme.slice(slash) : '/';
  }
  const trimmed = pathname.replace(/\/+$/, '');
  const segments = trimmed.split('/').slice(1);
  if (trimmed !== '' && segments.some((s) => s === '' || s === '.' || s === '..')) {
    throw new ConfigurationError('Superso: `baseUrl` path must not contain empty, "." or ".." segments.');
  }
  const versions = segments.filter((s) => /^v\d+$/.test(s)).length;
  if (versions > 1) {
    throw new ConfigurationError('Superso: `baseUrl` contains more than one API version segment (e.g. "/v1/v1").');
  }
  const versioned = segments.length > 0 && /^v\d+$/.test(segments[segments.length - 1]);
  return { url: prefix + trimmed, versioned };
}
