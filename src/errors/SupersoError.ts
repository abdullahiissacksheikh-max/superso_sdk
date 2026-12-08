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

  /**
   * The backend's own error code (e.g. `INSUFFICIENT_PERMISSIONS`,
   * `ACCESS_DENIED`, `ORIGIN_NOT_ALLOWED`) from the response envelope
   * `{ success:false, error:{ code, message, retry_after, policy, details } }`.
   * `code` stays the SDK's generic class code (`PERMISSION_ERROR`, …).
   */
  get backendCode(): string | undefined {
    const err = envelopeError(this.details);
    if (err && typeof err.code === 'string' && err.code) return err.code;
    // Legacy flat shape: { error: "CODE" }.
    const flat = this.details && typeof this.details === 'object' ? (this.details as Record<string, unknown>).error : undefined;
    return typeof flat === 'string' ? flat : undefined;
  }

  /** Server supplied retry delay in seconds, if any. No SDK auth request is retried automatically. */
  get retryAfterSeconds(): number | undefined {
    const err = envelopeError(this.details);
    const candidates = [err?.retry_after, this.details && typeof this.details === 'object' ? (this.details as Record<string, unknown>).retry_after : undefined];
    for (const value of candidates) {
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value;
    }
    return undefined;
  }

  /** For `INSUFFICIENT_PERMISSIONS`: the API key permission the operation required. */
  get requiredPermission(): string | undefined {
    const d = envelopeError(this.details)?.details;
    const v = d && typeof d === 'object' ? (d as Record<string, unknown>).required_permission : undefined;
    return typeof v === 'string' ? v : undefined;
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

function envelopeError(details: unknown): Record<string, unknown> | undefined {
  if (!details || typeof details !== 'object') return undefined;
  const err = (details as Record<string, unknown>).error;
  return err && typeof err === 'object' ? (err as Record<string, unknown>) : undefined;
}

/**
 * The SDK was configured incorrectly (e.g. an invalid `baseUrl`). Thrown
 * synchronously by the constructor; no request is sent.
 */
export class ConfigurationError extends SupersoError {
  constructor(message: string) {
    super({ message, code: 'CONFIGURATION_ERROR' });
    this.name = 'ConfigurationError';
  }
}

/**
 * The method has no supported public API contract and makes no request
 * (e.g. dashboard-only notification queue statistics). Deprecated methods
 * throw this instead of calling a route that does not exist.
 */
export class UnsupportedOperationError extends SupersoError {
  constructor(message: string) {
    super({ message, code: 'UNSUPPORTED_OPERATION' });
    this.name = 'UnsupportedOperationError';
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
 * Backend authorization codes (backend ARCH-08, SDK 0.6.0), read through
 * `error.backendCode`. HTTP status in brackets.
 *
 * - `POLICY_DENIED` [403] the project's policy (e.g. `users.create`,
 *   `notifications.send`, `database.manage`) does not allow the signed-in
 *   user → `PolicyDeniedError` (`error.policy` names the policy).
 * - `TRUSTED_KEY_REQUIRED` [403] the caller lacks the server-side authority
 *   the operation needs → `TrustedKeyRequiredError`. Listing every user's
 *   inbox needs a trusted server key. Payment refund/reversal/commit/cancel
 *   and Stripe capture/cancel/refund accept a trusted server key, a key with
 *   the `payments:server` scope, or a signed-in user allowed by the
 *   project's `payments.merchant` policy.
 * - `MISSING_ACCESS_TOKEN` [401] a signed-in user's access token is required
 *   (e.g. the notification inbox in an enforced project) →
 *   `UserTokenRequiredError`.
 * - `POLICY_UNAVAILABLE` [503] the policy could not be evaluated; the
 *   request was refused (fail closed). Retry later → `ServerError`.
 * - `ROLE_SOURCE_NOT_PROTECTED` [422] a collection used as a role source must
 *   have create/update/delete rules that are `false` or role-only.
 * - `ROLE_SOURCE_IN_USE` [409] a role-source collection cannot be renamed or
 *   deleted while a policy or rule references it.
 * - `FORBIDDEN_USER` [403] a notification inbox `user_id` differs from the
 *   signed-in user (stays the module's own error type; check `backendCode`).
 * - `USER_ID_REQUIRED` [400] no inbox user is known (no token and no
 *   `user_id`); project-wide inbox access is for trusted server keys only.
 */
export const AuthorizationErrorCodes = {
  POLICY_DENIED: 'POLICY_DENIED',
  TRUSTED_KEY_REQUIRED: 'TRUSTED_KEY_REQUIRED',
  MISSING_ACCESS_TOKEN: 'MISSING_ACCESS_TOKEN',
  POLICY_UNAVAILABLE: 'POLICY_UNAVAILABLE',
  ROLE_SOURCE_NOT_PROTECTED: 'ROLE_SOURCE_NOT_PROTECTED',
  ROLE_SOURCE_IN_USE: 'ROLE_SOURCE_IN_USE',
  FORBIDDEN_USER: 'FORBIDDEN_USER',
  USER_ID_REQUIRED: 'USER_ID_REQUIRED',
} as const;

export type AuthorizationErrorCode = (typeof AuthorizationErrorCodes)[keyof typeof AuthorizationErrorCodes];

/**
 * 403 `POLICY_DENIED`: the project's policy does not allow the signed-in
 * user to perform this operation. A `PermissionError`, so existing
 * `instanceof PermissionError` / `status === 403` handling keeps working.
 */
export class PolicyDeniedError extends PermissionError {
  constructor(message = "This operation is not allowed by the project's policy.", details?: unknown) {
    super(message, details);
    this.name = 'PolicyDeniedError';
  }

  /** The denying policy's name (e.g. `users.create`), from `error.details.policy`. */
  get policy(): string | undefined {
    const d = envelopeError(this.details)?.details;
    const v = d && typeof d === 'object' ? (d as Record<string, unknown>).policy : undefined;
    return typeof v === 'string' ? v : undefined;
  }
}

/**
 * 403 `TRUSTED_KEY_REQUIRED`: the caller lacks the server-side authority the
 * operation needs (a trusted server key; for payment refund/reversal/commit/
 * cancel and Stripe capture/cancel/refund also a `payments:server` key or a
 * signed-in user allowed by the `payments.merchant` policy). Never put a
 * trusted or `payments:server` key in a browser or mobile app — call the
 * operation from your own server. A `PermissionError`.
 */
export class TrustedKeyRequiredError extends PermissionError {
  constructor(message = 'This operation requires a trusted server key.', details?: unknown) {
    super(message, details);
    this.name = 'TrustedKeyRequiredError';
  }
}

/**
 * 401 `MISSING_ACCESS_TOKEN`: a signed-in user's access token is required
 * (sign the user in first). An `AuthenticationError`.
 */
export class UserTokenRequiredError extends AuthenticationError {
  constructor(message = "A signed-in user's access token is required.", details?: unknown) {
    super(message, details);
    this.name = 'UserTokenRequiredError';
  }
}

/**
 * Returns `true` exactly when `err` is one of:
 *
 *  - a `PolicyDeniedError` (403 `POLICY_DENIED`),
 *  - a `TrustedKeyRequiredError` (403 `TRUSTED_KEY_REQUIRED`),
 *  - a `UserTokenRequiredError` (401 `MISSING_ACCESS_TOKEN`), or
 *  - any `SupersoError` whose `backendCode` is `POLICY_UNAVAILABLE` (503,
 *    thrown as `ServerError`).
 *
 * Every other error — including plain 401/403s and other authorization
 * codes such as `FORBIDDEN_USER`, `USER_ID_REQUIRED`, `ROLE_SOURCE_*` —
 * returns `false`. Module error wrappers (notification, storage, AI,
 * payment) rethrow errors for which this is `true` unchanged instead of
 * wrapping them in the module's own error class.
 */
export function isAuthorizationPolicyError(err: unknown): err is SupersoError {
  if (err instanceof PolicyDeniedError || err instanceof TrustedKeyRequiredError || err instanceof UserTokenRequiredError) return true;
  return err instanceof SupersoError && err.backendCode === AuthorizationErrorCodes.POLICY_UNAVAILABLE;
}

function responseBackendCode(details: unknown): string | undefined {
  const err = envelopeError(details);
  if (err && typeof err.code === 'string' && err.code) return err.code;
  const flat = details && typeof details === 'object' ? (details as Record<string, unknown>).error : undefined;
  return typeof flat === 'string' ? flat : undefined;
}

/**
 * Maps an HTTP status code (and, for authorization failures, the backend
 * code) to the appropriate SupersoError subclass. This is the ONLY place
 * status→error mapping happens — used exclusively by the shared HttpClient
 * so every module gets identical error handling.
 */
export function errorFromResponse(status: number, message: string, details?: unknown): SupersoError {
  const backendCode = responseBackendCode(details);
  if (status === 400 || status === 422) return new ValidationError(message, details, status);
  if (status === 401) {
    if (backendCode === AuthorizationErrorCodes.MISSING_ACCESS_TOKEN) return new UserTokenRequiredError(message, details);
    return new AuthenticationError(message, details);
  }
  if (status === 403) {
    if (backendCode === AuthorizationErrorCodes.POLICY_DENIED) return new PolicyDeniedError(message, details);
    if (backendCode === AuthorizationErrorCodes.TRUSTED_KEY_REQUIRED) return new TrustedKeyRequiredError(message, details);
    return new PermissionError(message, details);
  }
  if (status === 404) return new NotFoundError(message, details);
  if (status === 409) return new ConflictError(message, details);
  if (status === 429) return new RateLimitError(message, details);
  if (status >= 500) return new ServerError(message, status, details);
  return new SupersoError({ message, status, details });
}
