import { HttpClient } from '../client/index.js';
import { encodeSegment } from '../utils/url.js';
import { ApiResponse } from '../types/index.js';
import { ValidationError } from '../errors/index.js';
import { toNotificationQuery } from './client.js';
import { EventError, withNotificationErrors } from './errors.js';
import { INotificationEventsModule } from './interfaces.js';
import {
  EventCreateRequest,
  EventHistoryParams,
  EventListParams,
  EventStatusUpdateRequest,
  EventTemplateMappingInput,
  EventTestRequest,
  EventUpdateRequest,
} from './requests.js';
import { EventHistoryResult, EventTemplatesResult, NotificationActionResult, TriggerResult } from './responses.js';
import { EventTemplateMapping, NotificationEvent, NotificationPage } from './types.js';

/**
 * NotificationEventsModule implements every `/v1/notifications/events` endpoint
 * documented in docs/notification.md ("Events" — Create/Update/Delete/List/
 * Get Event, Update Event Templates, Update Event Status, Event History).
 *
 * Two supported creation workflows, both via `create()`:
 *   - Workflow A: `create({ event_key, name })` — no `templates`. The event
 *     is created successfully with zero mappings; attach channels later with
 *     `mapTemplates()`.
 *   - Workflow B: `create({ event_key, name, templates: [...] })` — mapped
 *     at creation time.
 * `templates` is never required by this module or the backend — only
 * `notification.trigger()` requires at least one mapping to exist, and
 * fails with an `EventError`/`TriggerError` (HTTP 422, `event_no_templates`)
 * if none do.
 *
 * Not exposed as `superso.notification.events` — mirroring how `trigger()`,
 * `send()`, and `broadcast()` are flat top-level methods rather than
 * submodule properties, every method here is re-exposed as a flat,
 * Event-suffixed method on `NotificationModule` (`createEvent()`,
 * `updateEvent()`, etc.) per docs/notification.md's documented SDK surface.
 */
export class NotificationEventsModule implements INotificationEventsModule {
  constructor(private readonly client: HttpClient) {}

  /** `GET /events` — docs/notification.md "List Events". */
  list(params?: EventListParams): Promise<ApiResponse<NotificationPage<NotificationEvent>>> {
    return withNotificationErrors(
      () => this.client.get<NotificationPage<NotificationEvent>>('/notifications/events', { query: toNotificationQuery(params) }),
      EventError
    );
  }

  /** `GET /events/:id` — docs/notification.md "Get Event". */
  get(id: string): Promise<ApiResponse<NotificationEvent>> {
    return withNotificationErrors(
      () => this.client.get<NotificationEvent>(`/notifications/events/${encodeSegment(id)}`),
      EventError
    );
  }

  /**
   * `POST /events` — docs/notification.md "Create Event". `templates` is
   * optional (Workflow A/B — see class doc comment above); only `event_key`
   * and `name` are required.
   */
  create(request: EventCreateRequest): Promise<ApiResponse<NotificationEvent>> {
    validateEventCreateRequest(request);
    return withNotificationErrors(
      () => this.client.post<NotificationEvent>('/notifications/events', request),
      EventError
    );
  }

  /**
   * `PATCH /events/:id` — docs/notification.md "Update Event". All fields
   * optional. The backend also accepts `PUT` on the same path (identical
   * handler); this client uses `PATCH` since every field here is partial.
   * Supplying `templates: []` is valid — it clears all mappings without
   * deactivating the event (see Workflow A).
   */
  update(id: string, request: EventUpdateRequest): Promise<ApiResponse<NotificationEvent>> {
    return withNotificationErrors(
      () => this.client.patch<NotificationEvent>(`/notifications/events/${encodeSegment(id)}`, request),
      EventError
    );
  }

  /** `DELETE /events/:id` — docs/notification.md "Delete Event". */
  delete(id: string): Promise<ApiResponse<NotificationActionResult>> {
    return withNotificationErrors(
      () => this.client.delete<NotificationActionResult>(`/notifications/events/${encodeSegment(id)}`),
      EventError
    );
  }

  /**
   * `PATCH /events/:id/templates` — docs/notification.md "Update Event
   * Templates". Fully **replaces** the mapping set (set semantics — the
   * backend also accepts `PUT` on the same path with identical behavior).
   * Pass `[]` to clear all mappings.
   */
  mapTemplates(id: string, templates: EventTemplateMappingInput[]): Promise<ApiResponse<EventTemplateMapping[]>> {
    return withNotificationErrors(
      () => this.client.patch<EventTemplateMapping[]>(`/notifications/events/${encodeSegment(id)}/templates`, { templates }),
      EventError
    );
  }

  /**
   * `PATCH /events/:id/status` — docs/notification.md "Update Event Status".
   * Activates/deactivates without touching name, description, category, or
   * template mappings — prefer this over `update(id, { is_active })` when
   * that's the only change you're making.
   */
  updateStatus(id: string, request: EventStatusUpdateRequest): Promise<ApiResponse<NotificationEvent>> {
    return withNotificationErrors(
      () => this.client.patch<NotificationEvent>(`/notifications/events/${encodeSegment(id)}/status`, request),
      EventError
    );
  }

  /**
   * `GET /events/:id/history` — docs/notification.md "Event History". New in
   * v0.3.1 — this endpoint did not exist in earlier releases. Returns the
   * event plus every delivery attempt recorded against it (one entry per
   * channel per trigger call), backed by the same records `trigger()`
   * itself writes — never a separate, potentially-stale history table.
   */
  getHistory(id: string, params?: EventHistoryParams): Promise<ApiResponse<EventHistoryResult>> {
    return withNotificationErrors(
      () => this.client.get<EventHistoryResult>(`/notifications/events/${encodeSegment(id)}/history`, { query: toNotificationQuery(params) }),
      EventError
    );
  }

  /**
   * `GET /events/:id/templates` — the event's current channel → template
   * mappings (`{items, total}`). Added in 0.7.0.
   */
  templates(id: string): Promise<ApiResponse<EventTemplatesResult>> {
    if (!id) {
      throw new ValidationError('"id" is required.');
    }
    return withNotificationErrors(
      () => this.client.get<EventTemplatesResult>(`/notifications/events/${encodeSegment(id)}/templates`),
      EventError
    );
  }

  /**
   * `POST /events/:id/test` — test-fires an event for one recipient.
   * Server-side: needs the project's `notifications.send` policy or a
   * trusted server key. `recipient_id` is required. The backend does not
   * default `dry_run`: pass `dry_run: true` to avoid real delivery.
   * Added in 0.7.0.
   */
  test(id: string, request: EventTestRequest): Promise<ApiResponse<TriggerResult>> {
    if (!id) {
      throw new ValidationError('"id" is required.');
    }
    if (!request?.recipient_id) {
      throw new ValidationError('"recipient_id" is required.');
    }
    return withNotificationErrors(
      () => this.client.post<TriggerResult>(`/notifications/events/${encodeSegment(id)}/test`, request),
      EventError
    );
  }
}

function validateEventCreateRequest(request: EventCreateRequest): void {
  if (!request.event_key) {
    throw new ValidationError('"event_key" is required.');
  }
  if (!request.name) {
    throw new ValidationError('"name" is required.');
  }
  // templates is intentionally NOT validated as required here — see
  // Workflow A in the class doc comment. Only per-item shape is checked.
  for (const mapping of request.templates ?? []) {
    if (!mapping.channel || !mapping.template_slug) {
      throw new ValidationError('Each entry in "templates" requires "channel" and "template_slug".');
    }
  }
}
