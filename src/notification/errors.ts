import {
  isAuthorizationPolicyError,
  AuthenticationError,
  NetworkError,
  NotFoundError,
  PermissionError,
  RateLimitError,
  ServerError,
  SupersoError,
  ValidationError,
} from '../errors/index.js';

/**
 * Notification-specific error hierarchy, normalized from docs/notification.md
 * ("Error Responses" — flat `{success:false, message}` envelope, HTTP
 * 400/401/403/404/422/500) and the Trigger error codes table. Every
 * submodule routes its HTTP calls through `withNotificationErrors()` below
 * so application code only ever sees these types — never a raw fetch/Response
 * error or the backend's `{success, message}` body.
 *
 * `AuthenticationError`, `ValidationError`, and `RateLimitError` are reused
 * as-is from the shared SDK error hierarchy (re-exported below) rather than
 * duplicated as Notification-specific subclasses, per the mission's
 * documented error list.
 */
export { AuthenticationError, NetworkError, NotFoundError, PermissionError, RateLimitError, ServerError, ValidationError };

/** Base class for every Notification-domain error. */
export class NotificationError extends SupersoError {
  constructor(message: string, status?: number, code?: string, details?: unknown) {
    super({ message, status, code, details });
    this.name = 'NotificationError';
  }
}

/** A channel's delivery provider is not configured, disabled, or rejected the request (e.g. `channel_not_configured`). */
export class ProviderError extends NotificationError {
  constructor(message = 'The delivery provider for this channel is unavailable.', status?: number, details?: unknown) {
    super(message, status, 'PROVIDER_ERROR', details);
    this.name = 'ProviderError';
  }
}

/** `POST /send` or `POST /broadcast` failed to queue or deliver a notification. */
export class DeliveryError extends NotificationError {
  constructor(message = 'The notification could not be delivered.', status?: number, details?: unknown) {
    super(message, status, 'DELIVERY_ERROR', details);
    this.name = 'DeliveryError';
  }
}

/** An `/inbox/*` operation failed (item not found, invalid state transition, etc.). */
export class InboxError extends NotificationError {
  constructor(message = 'The inbox operation failed.', status?: number, details?: unknown) {
    super(message, status, 'INBOX_ERROR', details);
    this.name = 'InboxError';
  }
}

/** A `/templates/*` operation failed — includes both server-side rejections and client-side Template Validation Rule violations. */
export class TemplateError extends NotificationError {
  constructor(message = 'The template operation failed.', status?: number, details?: unknown) {
    super(message, status, 'TEMPLATE_ERROR', details);
    this.name = 'TemplateError';
  }
}

/**
 * `POST /trigger` failed. Carries the same HTTP status the shared client
 * already classified (404 → `event_not_found`, 422 → `event_inactive` /
 * `template_not_found` / `template_inactive` / `channel_not_configured` /
 * `render_error`, 400 → `recipient_required` — docs/notification.md
 * "Trigger error codes"). The backend's `{success, message}` envelope never
 * includes a machine-readable `code`, so callers should branch on `status`
 * and `message`, not on a fabricated `code` string.
 */
export class TriggerError extends NotificationError {
  constructor(message = 'The event trigger failed.', status?: number, details?: unknown) {
    super(message, status, 'TRIGGER_ERROR', details);
    this.name = 'TriggerError';
  }
}

/** A `/schedules/*` operation failed (invalid cron expression, unknown schedule, etc.). */
export class ScheduleError extends NotificationError {
  constructor(message = 'The schedule operation failed.', status?: number, details?: unknown) {
    super(message, status, 'SCHEDULE_ERROR', details);
    this.name = 'ScheduleError';
  }
}

/**
 * An `/events/*` operation failed — event not found, a mapped `template_slug`
 * doesn't resolve, a duplicate/mismatched channel mapping, or (specific to
 * this domain) HTTP 422 `event_no_templates` surfaced by a downstream
 * `trigger()` call for an event with zero channel mappings.
 */
export class EventError extends NotificationError {
  constructor(message = 'The event operation failed.', status?: number, details?: unknown) {
    super(message, status, 'EVENT_ERROR', details);
    this.name = 'EventError';
  }
}

type NotificationErrorConstructor = new (message: string, status?: number, details?: unknown) => NotificationError;

/**
 * Re-throws any error caught from a Notification HTTP call as the given
 * domain-specific `NotificationError` subclass, preserving the status/code/
 * details the shared `HttpClient` already extracted. Errors that are not a
 * `SupersoError` (i.e. did not come from the shared client) are wrapped as a
 * plain `NotificationError`. This is the single place per submodule that
 * translates a generic thrown error into a domain-specific one — mirroring
 * `withRealtimeRestErrors` in realtime/errors.ts.
 */
export async function withNotificationErrors<T>(
  operation: () => Promise<T>,
  ErrorClass: NotificationErrorConstructor
): Promise<T> {
  try {
    return await operation();
  } catch (err) {
    if (isAuthorizationPolicyError(err)) {
      // 0.6.0: PolicyDeniedError / TrustedKeyRequiredError / UserTokenRequiredError
      // and 503 POLICY_UNAVAILABLE surface unchanged from every module.
      throw err;
    }
    if (err instanceof AuthenticationError || err instanceof RateLimitError || err instanceof NetworkError) {
      // Already unambiguous and channel-agnostic — surface as-is.
      throw err;
    }
    if (err instanceof SupersoError) {
      throw new ErrorClass(err.message, err.status, err.details);
    }
    throw new ErrorClass(err instanceof Error ? err.message : 'Unknown notification error.');
  }
}
