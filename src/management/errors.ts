/** Safe control-plane failure; no credential/request body is retained. */
export class ManagementError extends Error {
  constructor(message: string, readonly code: string, readonly status?: number, readonly requestId?: string, readonly retryAfter?: string, readonly details?: unknown) {
    super(message); this.name = new.target.name;
  }
}
export class ManagementAuthenticationError extends ManagementError {}
export class ManagementPermissionError extends ManagementError {}
export class ManagementConflictError extends ManagementError {}
export class ManagementValidationError extends ManagementError {}
export class ManagementUnavailableError extends ManagementError {}
export class ManagementRateLimitError extends ManagementError {}
export class ManagementNotModifiedError extends ManagementError {}
export function managementError(code: string, status: number, requestId?: string, retryAfter?: string, details?: unknown): ManagementError {
  // Backend text can echo user input: expose a stable safe message, not upstream bodies.
  const message = `Superso management request failed (${status}).`;
  const C = status === 401 ? ManagementAuthenticationError : status === 403 ? ManagementPermissionError : [409, 412, 428].includes(status) ? ManagementConflictError : [400, 413, 422].includes(status) ? ManagementValidationError : status === 429 ? ManagementRateLimitError : status === 304 ? ManagementNotModifiedError : ManagementUnavailableError;
  return new C(message, code, status, requestId, retryAfter, details);
}
