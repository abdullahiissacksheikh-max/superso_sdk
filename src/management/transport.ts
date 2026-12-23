import { ManagementAuthenticationError, ManagementError, ManagementValidationError, managementError } from './errors.js';
import type { ApplyOptions, CredentialProvider, ManagementResult, MutationOptions, ReadOptions, WorkflowOptions } from './types.js';

export interface ManagementOptions { baseUrl: string; projectId: string; credentialProvider: CredentialProvider; timeoutMs?: number; fetch?: typeof globalThis.fetch }
export function requireNode(): void {
  const g = globalThis as typeof globalThis & { process?: { versions?: { node?: string } }; window?: unknown; document?: unknown };
  if (!g.process?.versions?.node || g.window !== undefined || g.document !== undefined) throw new ManagementValidationError('Management requires trusted Node.js tooling.', 'UNSUPPORTED_PLATFORM');
}
export function segment(value: string): string {
  if (typeof value !== 'string' || !value.trim() || value === '.' || value === '..') throw new ManagementValidationError('Invalid resource identifier.', 'VALIDATION_FAILED');
  return encodeURIComponent(value);
}
export function uuid(value: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) throw new ManagementValidationError('Expected UUID.', 'VALIDATION_FAILED');
  return value;
}
function finite(value: unknown): void {
  if (typeof value === 'number' && !Number.isFinite(value)) throw new ManagementValidationError('Numbers must be finite.', 'VALIDATION_FAILED');
  if (Array.isArray(value)) value.forEach(finite);
  else if (value && typeof value === 'object') Object.values(value).forEach(finite);
}
function safeDetails(value: unknown, secrets: readonly string[], depth = 0): unknown {
  if (depth > 5) return undefined;
  if (typeof value === 'string') return value.length <= 512 && !secrets.some(secret => secret && value.includes(secret)) ? value : undefined;
  if (value === null || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) return value;
  if (Array.isArray(value)) return value.slice(0, 100).map(item => safeDetails(item, secrets, depth + 1)).filter(item => item !== undefined);
  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value).slice(0, 100)) {
      if (/(token|secret|password|credential|authorization|cookie|api.?key|hpp.?key|device.?code|verifier|raw.?body)/i.test(key)) continue;
      const safe = safeDetails(item, secrets, depth + 1); if (safe !== undefined) result[key] = safe;
    }
    return result;
  }
  return undefined;
}
export class ManagementTransport {
  readonly projectId: string;
  private readonly base: string;
  private readonly fetcher: typeof globalThis.fetch;
  constructor(private readonly options: ManagementOptions) {
    requireNode(); this.projectId = uuid(options.projectId);
    let url: URL;
    try { url = new URL(options.baseUrl); } catch { throw new ManagementValidationError('Invalid management base URL.', 'VALIDATION_FAILED'); }
    if (url.username || url.password || url.search || url.hash || !/\/v\d+\/?$/.test(url.pathname) || (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) throw new ManagementValidationError('Use a versioned HTTPS base URL (HTTP loopback for tests only).', 'VALIDATION_FAILED');
    if (typeof options.credentialProvider !== 'function' || (options.timeoutMs !== undefined && (!Number.isFinite(options.timeoutMs) || options.timeoutMs <= 0))) throw new ManagementValidationError('Invalid management client options.', 'VALIDATION_FAILED');
    this.base = url.toString().replace(/\/$/, ''); this.fetcher = options.fetch ?? globalThis.fetch;
  }
  async request<T>(method: string, path: string, body?: unknown, query?: object, options: ReadOptions | MutationOptions | ApplyOptions | WorkflowOptions = {}, auth = true, global = false): Promise<ManagementResult<T>> {
    requireNode(); finite(body);
    if (path.includes('://') || !path.startsWith('/') || path.includes('..')) throw new ManagementValidationError('Invalid management path.', 'VALIDATION_FAILED');
    const mutation = method !== 'GET' && /^\/(database|policies|security\/enforcement)(\/|$)/.test(path) && !path.endsWith('/validate');
    if (mutation && !('planId' in options)) throw new ManagementValidationError('Resource mutation requires exact approved command options.', 'PRECONDITION_REQUIRED');
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if ('ifMatch' in options && options.ifMatch) headers['If-Match'] = options.ifMatch;
    if ('ifNoneMatch' in options && options.ifNoneMatch) headers['If-None-Match'] = options.ifNoneMatch;
    if ('planId' in options) {
      headers['X-Superso-Plan-ID'] = uuid(options.planId); headers['X-Superso-Approval-ID'] = uuid(options.approvalId);
      if ((options.ifMatch && options.ifNoneMatch) || (!options.ifMatch && options.ifNoneMatch !== '*')) throw new ManagementValidationError('Resource mutation requires a precondition.', 'PRECONDITION_REQUIRED');
    }
    if ('idempotencyKey' in options && options.idempotencyKey) headers['Idempotency-Key'] = uuid(options.idempotencyKey);
    if ('planId' in options && !('idempotencyKey' in options && options.idempotencyKey)) throw new ManagementValidationError('Mutation requires idempotency key.', 'PRECONDITION_REQUIRED');
    let token = '';
    if (auth) {
      let credential;
      try { credential = await this.options.credentialProvider(); } catch { throw new ManagementAuthenticationError('Management credential unavailable.', 'MANAGEMENT_UNAUTHENTICATED'); }
      if (!credential || credential.projectId !== this.projectId || !credential.accessToken || /\s/.test(credential.accessToken)) throw new ManagementAuthenticationError('Credential does not match selected project.', 'PROJECT_SCOPE_DENIED');
      if (credential.expiresAt && (!Number.isFinite(Date.parse(credential.expiresAt)) || Date.parse(credential.expiresAt) <= Date.now())) throw new ManagementAuthenticationError('Management credential expired.', 'MANAGEMENT_EXPIRED');
      token = credential.accessToken; headers.Authorization = `Bearer ${token}`;
    }
    const url = new URL(`${this.base}/management${global ? '' : `/projects/${this.projectId}`}${path}`);
    for (const [key, value] of Object.entries(query ?? {})) { if (value !== undefined) url.searchParams.set(key, String(value)); }
    const controller = new AbortController();
    const abort = () => controller.abort(); options.signal?.addEventListener('abort', abort, { once: true }); if (options.signal?.aborted) abort();
    const timer = setTimeout(abort, this.options.timeoutMs ?? 30000);
    try {
      let response: Response;
      try { response = await this.fetcher(url, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: controller.signal, redirect: 'error', credentials: 'omit', cache: 'no-store' }); }
      catch { throw new ManagementError('Management transport failed; inspect operation state before retrying a write.', 'TRANSPORT_FAILED'); }
      if (response.redirected || (response.status >= 300 && response.status < 400 && response.status !== 304)) throw new ManagementError('Management redirects are refused.', 'REDIRECT_REFUSED');
      const bootstrap = !auth && body && typeof body === 'object' ? Object.entries(body).filter(([key]) => /secret|device_code|code_verifier/.test(key)).map(([, value]) => String(value)) : [];
      const secrets = [token, ...bootstrap];
      const meta = (value: string | null | undefined) => typeof value === 'string' && !secrets.some(secret => secret && value.includes(secret)) ? value : undefined;
      const requestId = meta(response.headers.get('X-Request-ID'));
      if (response.status === 304) throw managementError('NOT_MODIFIED', 304, requestId);
      if (response.status === 204 && response.ok) return { data: undefined as T, status: 204, requestId };
      let envelope: { success?: boolean; data?: T; error?: { code?: string; retry_after?: string; details?: unknown } };
      try { envelope = await response.json() as typeof envelope; } catch { throw new ManagementError('Invalid management response.', 'INVALID_RESPONSE', response.status, requestId); }
      if (!envelope || typeof envelope !== 'object' || !response.ok || envelope.success !== true) {
        const safeCode = envelope?.error?.code;
        const code = typeof safeCode === 'string' && /^[A-Z][A-Z0-9_]{0,79}$/.test(safeCode) && !secrets.some(secret => secret && safeCode.includes(secret)) ? safeCode : 'REQUEST_FAILED';
        throw managementError(code, response.status, requestId, meta(response.headers.get('Retry-After') ?? envelope?.error?.retry_after), safeDetails(envelope?.error?.details, secrets));
      }
      return { data: envelope.data as T, etag: meta(response.headers.get('ETag')), requestId, status: response.status };
    } finally { clearTimeout(timer); options.signal?.removeEventListener('abort', abort); token = ''; }
  }
}
