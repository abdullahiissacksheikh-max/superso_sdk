import {
  AuthenticationError,
  NetworkError,
  NotFoundError,
  PermissionError,
  RateLimitError,
  ServerError,
  SupersoError,
  ValidationError,
} from '../errors/index.js';
import { ErrorFrame } from './protocol.js';

/**
 * Realtime-specific error hierarchy, normalized from docs/realtime.md §16
 * (Error Codes). Every submodule routes both WebSocket error frames and
 * REST failures through the mapping functions below — no submodule
 * reimplements this translation, and application code never sees a raw
 * WebSocket `error` frame or fetch/Response error.
 *
 * `AuthenticationError`, `PermissionError`, `ValidationError`,
 * `NotFoundError`, `RateLimitError`, `ServerError`, and `NetworkError` are
 * reused as-is from the shared SDK error hierarchy (re-exported below)
 * rather than duplicated as Realtime-specific subclasses.
 */
export { AuthenticationError, NetworkError, NotFoundError, PermissionError, RateLimitError, ServerError, ValidationError };

/** Base class for every Realtime-domain error. Carries the documented machine-readable `code`. */
export class RealtimeError extends SupersoError {
  readonly errorCode?: string;

  constructor(message: string, errorCode?: string, status?: number, details?: unknown) {
    super({ message, status, code: errorCode, details });
    this.name = 'RealtimeError';
    this.errorCode = errorCode;
  }
}

/** WebSocket connection could not be established, closed unexpectedly, or reconnect was exhausted. */
export class ConnectionError extends RealtimeError {
  constructor(message = 'The realtime connection failed.', errorCode?: string, details?: unknown) {
    super(message, errorCode, undefined, details);
    this.name = 'ConnectionError';
  }
}

/** A `subscribe`/`unsubscribe` request failed (channel or subscriber limits, denied access). */
export class SubscriptionError extends RealtimeError {
  constructor(message = 'The channel subscription request failed.', errorCode?: string, details?: unknown) {
    super(message, errorCode, 429, details);
    this.name = 'SubscriptionError';
  }
}

/** A request/response-correlated call (subscribe, publish, presence, ping) did not receive a reply in time. */
export class TimeoutError extends RealtimeError {
  constructor(message = 'The realtime request timed out waiting for a server response.', details?: unknown) {
    super(message, 'TIMEOUT', undefined, details);
    this.name = 'TimeoutError';
  }
}

/** A malformed or unrecognized WebSocket frame was sent or received. */
export class ProtocolError extends RealtimeError {
  constructor(message = 'A realtime protocol error occurred.', errorCode?: string, details?: unknown) {
    super(message, errorCode, 400, details);
    this.name = 'ProtocolError';
  }
}

/**
 * Maps a documented WebSocket `error` frame (docs/realtime.md §16
 * WebSocket Error Codes) to the appropriate Realtime error type.
 */
export function mapRealtimeErrorFrame(frame: ErrorFrame): SupersoError {
  switch (frame.code) {
    case 'API_KEY_MISSING':
    case 'API_KEY_INVALID':
    case 'AUTH_REQUIRED':
      return new AuthenticationError(frame.message, frame);
    case 'REALTIME_DISABLED':
      return new ConnectionError(frame.message, frame.code, frame);
    case 'CHANNEL_LIMIT_EXCEEDED':
    case 'SUBSCRIBER_LIMIT_EXCEEDED':
      return new SubscriptionError(frame.message, frame.code, frame);
    case 'CHANNEL_REQUIRED':
    case 'UNKNOWN_TYPE':
    case 'MESSAGE_TOO_LARGE':
      return new ProtocolError(frame.message, frame.code, frame);
    case 'RATE_LIMIT_EXCEEDED':
      return new RateLimitError(frame.message, frame);
    case 'PRESENCE_DISABLED':
    case 'BROADCAST_DISABLED':
      return new RealtimeError(frame.message, frame.code, 403, frame);
    case 'SERVER_ERROR':
      return new ServerError(frame.message, 500, frame);
    default:
      return new RealtimeError(frame.message, frame.code, undefined, frame);
  }
}

interface RawRealtimeErrorBody {
  error?: {
    code?: string;
    message?: string;
  };
}

/**
 * Maps a thrown error from a REST call (docs/realtime.md §13 SDK REST
 * endpoints, §16 REST Error Codes) to the appropriate Realtime error type.
 * Mirrors the shared HttpClient's status-based classification, overriding
 * only where the documented `error.code` distinguishes a more specific
 * Realtime-domain error.
 */
export function mapRealtimeRestError(err: unknown): SupersoError {
  if (!(err instanceof SupersoError)) {
    return new RealtimeError(err instanceof Error ? err.message : 'Unknown realtime error.');
  }

  const body = err.details as RawRealtimeErrorBody | undefined;
  const code = body?.error?.code;
  const message = body?.error?.message ?? err.message;

  switch (code) {
    case 'API_KEY_MISSING':
    case 'API_KEY_INVALID':
      return new AuthenticationError(message, err.details);
    default:
      // Already correctly classified by the shared client (PermissionError,
      // ValidationError, NotFoundError, ServerError, NetworkError, ...).
      return err;
  }
}

/** Wraps a single Realtime REST call, translating any thrown error through `mapRealtimeRestError`. */
export async function withRealtimeRestErrors<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (err) {
    throw mapRealtimeRestError(err);
  }
}
