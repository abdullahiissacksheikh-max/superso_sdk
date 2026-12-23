import { SupersoError, SupersoErrorOptions } from '../errors/index.js';

/**
 * Media error contract (contract §8, `backend/internal/modules/media/errors/errors.go`).
 *
 * Every failed Media response carries `{"success": false, "error": {"code", "message"}}`
 * with a stable `MEDIA_*` code. The shared `HttpClient` first maps the HTTP
 * status to the shared hierarchy (`PermissionError`, `NotFoundError`, …);
 * `withMediaErrors()` then re-throws it as the matching Media subclass whose
 * `code` is the backend's `MEDIA_*` code (`err.code === 'MEDIA_NOT_HOST'`).
 * The original shared error stays available as `err.original`, so
 * status-based handling (`err.original instanceof PermissionError`, or just
 * `err.status === 403`) keeps working.
 *
 * Errors that are not Media errors (e.g. an invalid API key rejected by the
 * shared API-key middleware, network failures) are passed through unchanged.
 */

/** Every canonical Media error code (`errors.go`). */
export const MEDIA_ERROR_CODES = [
  'MEDIA_INVALID_REQUEST',
  'MEDIA_VALIDATION_FAILED',
  'MEDIA_UNAUTHORIZED',
  'MEDIA_FORBIDDEN',
  'MEDIA_PROJECT_ACCESS_DENIED',
  'MEDIA_NOT_HOST',
  'MEDIA_INSUFFICIENT_RANK',
  'MEDIA_PARTICIPANT_MISMATCH',
  'MEDIA_DISABLED',
  'MEDIA_MODERATION_DISABLED',
  'MEDIA_GUESTS_NOT_ALLOWED',
  'MEDIA_ROOM_LOCKED',
  'MEDIA_KICKED',
  'MEDIA_BANNED',
  'MEDIA_PUBLISH_NOT_ALLOWED',
  'MEDIA_WAITING_ROOM_REQUIRED',
  'MEDIA_NOT_ADMITTED',
  'MEDIA_INVALID_PASSWORD',
  'MEDIA_IN_BREAKOUT',
  'MEDIA_SESSION_NOT_FOUND',
  'MEDIA_PARTICIPANT_NOT_FOUND',
  'MEDIA_BREAKOUT_NOT_FOUND',
  'MEDIA_WAITING_ENTRY_NOT_FOUND',
  'MEDIA_SPEAKER_ENTRY_NOT_FOUND',
  'MEDIA_REQUEST_NOT_FOUND',
  'MEDIA_NOT_FOUND',
  'MEDIA_SESSION_ENDED',
  'MEDIA_INVALID_STATE',
  'MEDIA_CONFLICT',
  'MEDIA_SESSION_FULL',
  'MEDIA_SESSION_LIMIT_REACHED',
  'MEDIA_BUDGET_EXHAUSTED',
  'MEDIA_INTERNAL',
] as const;

export type MediaErrorCode = (typeof MEDIA_ERROR_CODES)[number];

/**
 * Codes of the signaling `disconnect` frame (sent before a server-initiated
 * close; the socket is then closed with WebSocket close code 4000 and the
 * code as close reason).
 */
export const MEDIA_DISCONNECT_CODES = [
  'MEDIA_KICKED',
  'MEDIA_BANNED',
  'MEDIA_SESSION_ENDED',
  'MEDIA_BREAKOUT_MOVED',
  'MEDIA_BREAKOUT_CLOSED',
  'MEDIA_PUBLISH_REVOKED',
  'MEDIA_LEFT',
  'MEDIA_SUPERSEDED',
  'MEDIA_CONNECTION_TIMEOUT',
] as const;

export type MediaDisconnectCode = (typeof MEDIA_DISCONNECT_CODES)[number];

/** Base class for every error specific to the Media module. `code` is the backend `MEDIA_*` code when known. */
export class MediaError extends SupersoError {
  /** The shared-hierarchy error the HTTP layer raised (status-based), if this error wraps one. */
  readonly original?: SupersoError;

  constructor(options: SupersoErrorOptions & { original?: SupersoError }) {
    super(options);
    this.name = 'MediaError';
    this.original = options.original;
  }
}

/** Session lookup/lifecycle failures: MEDIA_SESSION_NOT_FOUND, MEDIA_SESSION_ENDED, MEDIA_SESSION_LIMIT_REACHED. */
export class SessionError extends MediaError {
  constructor(message: string, status?: number, code?: string, details?: unknown, original?: SupersoError) {
    super({ message, status, code: code ?? 'SESSION_ERROR', details, original });
    this.name = 'SessionError';
  }
}

/**
 * Admission refusals (join, signaling, self-service on a removed participant):
 * MEDIA_GUESTS_NOT_ALLOWED, MEDIA_ROOM_LOCKED, MEDIA_KICKED, MEDIA_BANNED,
 * MEDIA_SESSION_FULL, MEDIA_INVALID_PASSWORD, MEDIA_WAITING_ROOM_REQUIRED,
 * MEDIA_NOT_ADMITTED, MEDIA_IN_BREAKOUT, MEDIA_PUBLISH_NOT_ALLOWED.
 */
export class SessionAccessError extends SessionError {
  constructor(message: string, status?: number, code?: string, details?: unknown, original?: SupersoError) {
    super(message, status, code ?? 'SESSION_ACCESS_ERROR', details, original);
    this.name = 'SessionAccessError';
  }
}

/** Participant failures: MEDIA_PARTICIPANT_NOT_FOUND, MEDIA_PARTICIPANT_MISMATCH (wrong/missing participant proof). */
export class ParticipantError extends MediaError {
  constructor(message: string, status?: number, code?: string, details?: unknown, original?: SupersoError) {
    super({ message, status, code: code ?? 'PARTICIPANT_ERROR', details, original });
    this.name = 'ParticipantError';
  }
}

/** Voice-room calls that failed with MEDIA_SESSION_NOT_FOUND (the id is not a voice room of this project). */
export class VoiceRoomError extends MediaError {
  constructor(message: string, status?: number, code?: string, details?: unknown, original?: SupersoError) {
    super({ message, status, code: code ?? 'VOICE_ROOM_ERROR', details, original });
    this.name = 'VoiceRoomError';
  }
}

/** Signaling WebSocket failures (never an HTTP status — browsers cannot read the HTTP refusal of an upgrade). */
export class WebSocketError extends MediaError {
  constructor(message: string, code?: string, details?: unknown) {
    super({ message, code: code ?? 'WEBSOCKET_ERROR', details });
    this.name = 'WebSocketError';
  }
}

/** Telemetry push failures that are not a more specific Media error. */
export class TelemetryError extends MediaError {
  constructor(message: string, status?: number, details?: unknown, code?: string, original?: SupersoError) {
    super({ message, status, code: code ?? 'TELEMETRY_ERROR', details, original });
    this.name = 'TelemetryError';
  }
}

/** Moderation failures. */
export class ModerationError extends MediaError {
  constructor(message: string, status?: number, code?: string, details?: unknown, original?: SupersoError) {
    super({ message, status, code: code ?? 'MODERATION_ERROR', details, original });
    this.name = 'ModerationError';
  }
}

/**
 * Host authorization failures: MEDIA_NOT_HOST (caller is not a privileged
 * participant of the session / no end-user token), MEDIA_INSUFFICIENT_RANK
 * (target has equal or higher rank), MEDIA_MODERATION_DISABLED (project
 * setting `moderation_enabled = false`).
 */
export class HostAuthorizationError extends ModerationError {
  constructor(message: string, status?: number, code?: string, details?: unknown, original?: SupersoError) {
    super(message, status, code ?? 'HOST_AUTHORIZATION_ERROR', details, original);
    this.name = 'HostAuthorizationError';
  }
}

/** A session-scoped sub-resource was not found: breakout room, waiting entry, speaker-queue entry, permission request, or generic MEDIA_NOT_FOUND. */
export class MediaResourceNotFoundError extends MediaError {
  constructor(message: string, status?: number, code?: string, details?: unknown, original?: SupersoError) {
    super({ message, status, code: code ?? 'MEDIA_NOT_FOUND', details, original });
    this.name = 'MediaResourceNotFoundError';
  }
}

const SESSION_CODES = new Set<string>(['MEDIA_SESSION_NOT_FOUND', 'MEDIA_SESSION_ENDED', 'MEDIA_SESSION_LIMIT_REACHED']);
const ACCESS_CODES = new Set<string>([
  'MEDIA_GUESTS_NOT_ALLOWED',
  'MEDIA_ROOM_LOCKED',
  'MEDIA_KICKED',
  'MEDIA_BANNED',
  'MEDIA_SESSION_FULL',
  'MEDIA_BUDGET_EXHAUSTED',
  'MEDIA_INVALID_PASSWORD',
  'MEDIA_WAITING_ROOM_REQUIRED',
  'MEDIA_NOT_ADMITTED',
  'MEDIA_IN_BREAKOUT',
  'MEDIA_PUBLISH_NOT_ALLOWED',
]);
const PARTICIPANT_CODES = new Set<string>(['MEDIA_PARTICIPANT_NOT_FOUND', 'MEDIA_PARTICIPANT_MISMATCH']);
const HOST_CODES = new Set<string>(['MEDIA_NOT_HOST', 'MEDIA_INSUFFICIENT_RANK', 'MEDIA_MODERATION_DISABLED']);
const RESOURCE_CODES = new Set<string>([
  'MEDIA_BREAKOUT_NOT_FOUND',
  'MEDIA_WAITING_ENTRY_NOT_FOUND',
  'MEDIA_SPEAKER_ENTRY_NOT_FOUND',
  'MEDIA_REQUEST_NOT_FOUND',
  'MEDIA_NOT_FOUND',
]);

/** Call context, used to pick a more specific class for context-dependent codes. */
export type MediaErrorContext = 'default' | 'voice' | 'telemetry';

/** Extracts the backend `error.code` from an error body (`{error: {code}}`), if present. */
export function extractMediaCode(details: unknown): string | undefined {
  if (details && typeof details === 'object') {
    const err = (details as { error?: unknown }).error;
    if (err && typeof err === 'object' && typeof (err as { code?: unknown }).code === 'string') {
      return (err as { code: string }).code;
    }
  }
  return undefined;
}

/** Maps a shared SDK error carrying a `MEDIA_*` body to its Media subclass. Returns the input unchanged otherwise. */
export function toMediaError(err: unknown, context: MediaErrorContext = 'default'): unknown {
  if (!(err instanceof SupersoError) || err instanceof MediaError) return err;
  const code = extractMediaCode(err.details);
  if (!code || !code.startsWith('MEDIA_')) return err;
  const { message, status, details } = err;
  if (code === 'MEDIA_SESSION_NOT_FOUND' && context === 'voice') return new VoiceRoomError(message, status, code, details, err);
  if (SESSION_CODES.has(code)) return new SessionError(message, status, code, details, err);
  if (ACCESS_CODES.has(code)) return new SessionAccessError(message, status, code, details, err);
  if (PARTICIPANT_CODES.has(code)) return new ParticipantError(message, status, code, details, err);
  if (HOST_CODES.has(code)) return new HostAuthorizationError(message, status, code, details, err);
  if (RESOURCE_CODES.has(code)) return new MediaResourceNotFoundError(message, status, code, details, err);
  if (context === 'telemetry') return new TelemetryError(message, status, details, code, err);
  return new MediaError({ message, status, code, details, original: err });
}

/** Wraps a call through the shared `HttpClient`, re-throwing Media error bodies as Media subclasses. */
export async function withMediaErrors<T>(fn: () => Promise<T>, context: MediaErrorContext = 'default'): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    throw toMediaError(err, context);
  }
}

/** Returns the `MEDIA_*` code of an error thrown by the Media SDK, if any. */
export function mediaErrorCode(err: unknown): string | undefined {
  if (err instanceof MediaError && typeof err.code === 'string' && err.code.startsWith('MEDIA_')) return err.code;
  if (err instanceof SupersoError) return extractMediaCode(err.details);
  return undefined;
}

/** `true` when `err` is a Media error (optionally with the given `MEDIA_*` code). */
export function isMediaError(err: unknown, code?: MediaErrorCode | MediaDisconnectCode): err is MediaError {
  if (!(err instanceof MediaError)) return false;
  return code === undefined || err.code === code;
}
