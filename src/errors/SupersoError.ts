/**
 * Shared SDK error hierarchy. Every module throws these — and only these —
 * so consumers can rely on a single set of error types regardless of which
 * module (auth, database, storage, realtime, media, notifications, payment,
 * ai) raised the error.
 */

export interface SupersoErrorOptions {
  message: string;
  status?: number;
  code?: string;
  details?: unknown;
}

/** Base class for every error thrown by the SDK. */
export class SupersoError extends Error {
  readonly status?: number;
  readonly code?: string;
  readonly details?: unknown;

  /** Backend policy code, when supplied in the response envelope. */
  get backendCode(): string | undefined {
    if (!this.details || typeof this.details !== 'object') return undefined;
    const value = (this.details as Record<string, unknown>).error;
    return typeof value === 'string' ? value : undefined;
  }

  /** Server supplied retry delay. No SDK auth request is retried automatically. */
  get retryAfterSeconds(): number | undefined {
    if (!this.details || typeof this.details !== 'object') return undefined;
    const value = (this.details as Record<string, unknown>).retry_after;
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
  }

  constructor(options: SupersoErrorOptions) {
    super(options.message);
    this.name = 'SupersoError';
    this.status = options.status;
    this.code = options.code;
    this.details = options.details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** Request payload failed validation (HTTP 400 / 422). */
export class ValidationError extends SupersoError {
  /** `status` is the real HTTP status (400 or 422); defaults to 400 for client-side validation. */
  constructor(message: string, details?: unknown, status: 400 | 422 = 400) {
    super({ message, status, code: 'VALIDATION_ERROR', details });
    this.name = 'ValidationError';
  }
}

/** Missing, invalid, or expired credentials (HTTP 401). */
export class AuthenticationError extends SupersoError {
  constructor(message = 'Authentication failed.', details?: unknown) {
    super({ message, status: 401, code: 'AUTHENTICATION_ERROR', details });
    this.name = 'AuthenticationError';
  }
}

/** Authenticated but not authorized for this action (HTTP 403). */
export class PermissionError extends SupersoError {
  constructor(message = 'You do not have permission to perform this action.', details?: unknown) {
    super({ message, status: 403, code: 'PERMISSION_ERROR', details });
    this.name = 'PermissionError';
  }
}

/** Requested resource does not exist (HTTP 404). */
export class NotFoundError extends SupersoError {
  constructor(message = 'The requested resource was not found.', details?: unknown) {
    super({ message, status: 404, code: 'NOT_FOUND_ERROR', details });
    this.name = 'NotFoundError';
  }
}

/** Resource already exists, e.g. duplicate email/phone (HTTP 409). */
export class ConflictError extends SupersoError {
  constructor(message = 'This resource already exists.', details?: unknown) {
    super({ message, status: 409, code: 'CONFLICT_ERROR', details });
    this.name = 'ConflictError';
  }
}

/** Too many requests in a given time window (HTTP 429). */
export class RateLimitError extends SupersoError {
  constructor(message = 'Too many requests, please try again later.', details?: unknown) {
    super({ message, status: 429, code: 'RATE_LIMIT_ERROR', details });
    this.name = 'RateLimitError';
  }
}

/** Request never reached the server (timeout, DNS, offline, aborted). */
export class NetworkError extends SupersoError {
  constructor(message = 'A network error occurred while contacting Superso.', details?: unknown) {
    super({ message, status: undefined, code: 'NETWORK_ERROR', details });
    this.name = 'NetworkError';
  }
}

/** Superso responded with a server-side failure (HTTP 5xx). */
export class ServerError extends SupersoError {
  constructor(message = 'Superso encountered an internal error.', status = 500, details?: unknown) {
    super({ message, status, code: 'SERVER_ERROR', details });
    this.name = 'ServerError';
  }
}

/**
 * Maps an HTTP status code to the appropriate SupersoError subclass. This is
 * the ONLY place status→error mapping happens — used exclusively by the
 * shared HttpClient so every module gets identical error handling.
 */
export function errorFromResponse(status: number, message: string, details?: unknown): SupersoError {
  if (status === 400 || status === 422) return new ValidationError(message, details, status);
  if (status === 401) return new AuthenticationError(message, details);
  if (status === 403) return new PermissionError(message, details);
  if (status === 404) return new NotFoundError(message, details);
  if (status === 409) return new ConflictError(message, details);
  if (status === 429) return new RateLimitError(message, details);
  if (status >= 500) return new ServerError(message, status, details);
  return new SupersoError({ message, status, details });
}
